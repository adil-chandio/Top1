# 16 — GOD-DIRECTOR ROADMAP: turning this OS from a checklist into a controller

Asked for: the full forward plan to take the director to God level. Written as a sequence of phases that
each **end in a test**, because in this studio an unverified capability is a bug with a nicer name.

## 0 — Definition, so we can tell when we have arrived

**God level = prompt → delivered master with zero human edits, every gate green, inside a declared render
budget, and the next film measurably better because this one happened.** Five axes, with the honest
current state measured in this repository today:

| axis | what it means | where we are (verified) |
| --- | --- | --- |
| **Taste** | what to shoot, which beat, which atomic camera move | 24 `world_archetypes`, 9 registered fingerprints, anti-clone ≥ 65 % enforced; **no shot grammar, no outcome memory** |
| **Craft** | rig, skin, light, cloth, face, sound | 65-joint cast, IK + garments, HDR/GTAO composer, forged surfaces; **`facial_life_sdk.js` exists and is baked into `face-tracks.json` but is not yet applied to pixels** (0 morph targets, no jaw bone) |
| **Verification** | proof the frame is good, not proof the contract is met | 15 doctrine files, 543-line linter, `look_forensics.py`, `loop_seek.py`, `test_face_tracks.py`, forensic MP4 audit; **each gate stands alone — nothing merges them into one verdict per shot** |
| **Economics** | knowing what an iteration costs before spending it | known only in folklore: 0.24 fps × 76-frame chunks × 19 chunks ≈ **72 min** per full film on 2 SwiftShader workers in 3.9 GB, stills ≈ 85 s; **no budget field in the schema, no planner, no measured-vs-predicted ledger** |
| **Memory** | the studio learns without a human restating it | `register_fingerprint.py` stores structure only; **no outcome ledger** |

Everything below is a move on one of those five rows.

---

## 1 — Close the open debts first (no new autonomy on a broken base)
1. **1.1 Apply the face (Craft).** `onBeforeCompile` deform pass over the *existing*
   `Wolf3D_Head`/`Wolf3D_Beard`/`Wolf3D_Teeth` materials (never swap the material — swapping wipes the
   painted atlas, already burned once), jaw pivot derived from the `Head` joint, weights from
   `createFaceTrackSampler`. Alternative if the pass looks rubbery: add + skin a `Jaw` bone to the cast.
   *Done when:* a still rendered at a wide-open frame shows a measurably darker mouth cavity than the
   same still at REST — checked by a new `tools/mouth_openness_check.py` that samples the mouth ROI
   (no eye judgement, no model), **and** `auditActorBiomechanicsWorld` still returns 0 violations.
2. **1.2 `tools/animate3d_bake.py` (Craft).** BVH → retarget → `projects/<slug>/motion-tracks.json`
   with the 5 audits of reference 15 (bone-length ≤ 0.5 %, foot-glide, root/floor, 30 fps grid, biomech
   audit). Built and tested against a synthetic BVH so the contract is ready *before* any paid capture.
3. **1.3 Splat decision (Taste, one day).** A WebGPU still-capture sidecar producing real-world
   `SPZ`/PLY background plates, or a written rejection. Either outcome is fine; drift is not.
4. **1.4 Test hygiene (Verification).** `tools/` currently reports 9 pre-existing failures
   (`tools/research-agent`, `tools/monarch-cockroach`) that need env/artifacts. Make them skip with the
   restore command in the reason (the pattern we used for the stick gates) so **"all green" means all green.**

## 2 — The Verdict Engine: one number and one defect per shot
`tools/director-producer-os/validators/frame_critic.py` merges everything that already exists into
`projects/<slug>/critic.json`: per shot → `look_forensics` row (beta / alpha / `flatness_lit` vs the
committed baseline), silhouette gate, face-track coverage + peak jaw, biomechanics count, eye-trace and
`180°`/`30°` continuity, loop contribution, caption-beat alignment; then `score` (0–100), `top_defect`,
and `suggested_action` — **which must be an id from the action catalog in §3, never free text.**
*Done when (this is a real test, not a demo):* seeded with the measured truth of this film the critic
ranks **S13/S16/S12/S11 (risk 25.0–25.5) worse than S08 (2.2)** and names `flatness_lit` as the top
defect on the wide shots — i.e. it reproduces a verdict we already verified by hand, in seconds, every
time, without us.

## 3 — Atomic shot ops + a machine-readable repair catalog (the Director becomes a solver)
1. Schema: `shots[].ops` = atomic `{op: dolly|orbit|crane|pan|tilt|zoom|arc, from, to, ease, t0, t1}`
   (the parametric-trajectory idea from CinemaTraj, arXiv 2607.26910 — atomic ops keep an orbit an
   orbit instead of a hallucinated spline), plus `shots[].collision: {mode: sdf|aabb, margin}`.
2. New `tools/director-producer-os/catalog/fix_actions.json`: every admissible repair with
   `{id, what, touches, cost_stills, cost_full, gate, reversibility}` — e.g.
   `A-MIDGROUND-TEXTURE`, `A-JAW-DEFORM`, `A-REFRAME-90`, `A-SHADOW-TEXEL`, `A-GRADE-RELAX`,
   `A-SPLAT-PLATE`, `A-MOTION-TRACK-RETARGET`.
3. Two continuity rules into the linter: a cut that flips ≥ 180° is an error unless justified
   (drone-shot work, arXiv 1904.02579, already found 90° switches keep the actor framed), and any
   `A-GRADE-*` action is refused while `loop_mae` headroom < 15 % (we are at 4.964 against a 6.0
   ceiling: **the grade is the constraint now, not the surfaces**).
*Done when:* `director_linter.py --check-actions` proves every `suggested_action` a critic can emit is
executable (id exists, gate exists, cost declared) — no orphan advice.

## 4 — The loop: Propose → Verify → Revise, bounded (Law A12)
`tools/monarch-v6-imax-sdk/cli/director_run.mjs <topic>`:
research gate (≥3 sources in `epistemic_ledger`) → draft plan → lint → **plan repair ≤ 3 rounds**
→ stills render (≈85 s) → critic → **visual repair ≤ 2 rounds, stills-only** → full master (≈72 min)
→ forensic gates + `look_forensics --baseline` + `loop_seek` + face/motion audits → contact sheet +
Drive upload + report.
* Law A12 (bounded autonomy): rounds are finite and declared in the plan (`iteration_budget`); a red
  gate **stops and reports**, it never "optimises" past a contract; no full render before the still set
  is green; nothing skips silently.
* Done when: a topic nobody has planned before goes prompt → Drive link with 0 human edits, and the run
  log shows every gate id with its measured value.

## 5 — Economics: a Producer that knows what a night costs
`validators/budget_planner.py` + `catalog/render_costs.json`. Every plan declares
`iteration_budget: {stills_passes, full_renders, gpu_minutes}`; the planner prices the plan
(0.24 fps × 1380 fr ÷ workers), refuses over-budget plans before the first render, records
predicted-vs-actual per run, and keeps a rolling median so the estimate stops being folklore. Triage
rule it enforces: a change touching one material goes to stills only; a change touching light/exposure
must re-run `verify_imax_mp4` because `loop_mae` and `min_luma` live there.
*Done when:* an over-budget plan fails lint, and the ledger shows measured minutes within ±20 % of
prediction after 3 films.

## 6 — Memory: the ledger that makes the next film better (this is the actual "God" property)
`catalog/outcome_ledger.json`, written by Gate 6 alongside `register_fingerprint.py`: for every shot →
`{archetype, look preset, textures, action ids applied}` × `{beta, alpha, flatness_lit, clip_ratio,
loop_mae, LUFS, peak jaw, blink count, retention clock}`. The Director then **starts** from it: a new
pre-dawn lane plan arrives already carrying `A-MIDGROUND-TEXTURE`, because "wide lane + forged plaster,
no grain" is on record at `flatness_lit ≈ 0.80` against a photographic 0.26.
*Done when:* `director_linter --require-ledger` reports, for each shot, which prior production validated
its look preset, and a fresh plan reuses ≥ 1 ledger-derived choice while keeping anti-clone divergence
≥ 65 % — learning without cloning, provable at the same time.

## 7 — Taste uplink (optional, after 1–6)
`catalog/shot_grammar.json` distilled from our own green shots (camera move families, durations, what
they were used for) plus the reference-creator beat anatomy of reference 12; `pyiqa`
(NIQE/BRISQUE/MUSIQ/TOPIQ/MANIQA) as a **rank-only** second opinion between two candidate looks, never a
target — Fan et al. (CVPR 2014) measured that excess polish *lowers* judged realism, and a model score
that is also a goal is the fastest way to gamed, weightless frames.

---

## Status, 2026-12-03 — what is actually done (do not re-plan these)

* **Phase 2 (Verdict Engine): shipped.** `tools/director-producer-os/validators/frame_critic.py` +
  `catalog/fix_actions.json` (12 priced actions, each with `touches`/`cost_stills`/`cost_full`/`gate`/
  `reversibility`/`run`). Severity comes from `look_forensics.defect_severities`, so the critic and the
  look gate cannot disagree. Acceptance is `tools/director-producer-os/tests/test_frame_critic.py`
  (16 tests: planted defects in synthetic plates, the hand-verified ranking of the 16 real plates read
  from `look-baseline.json`, orphan-action and mispricing hard-fails, missing-data-is-a-finding).
  Laws written down in **reference 17 (A13–A17)**.
* **Debt 1.4: paid.** `pytest tools` is 97 passed / 16 skipped / **0 failed**; the artifact gates and the
  stale `outlier_scan` facade suite now skip *with the missing file named and the restore command printed*
  (law A17) instead of sitting red.
* **Still open, in order:** 1.1 apply the face (`onBeforeCompile` over the existing head/beard/teeth
  materials, proven by a new `mouth_openness_check`), 1.2 `tools/animate3d_bake.py` → `motion-tracks.json`
  (+ its 5 audits; DeepMotion is paid and not authorised), 1.3 splat go/no-go or written rejection,
  3 `shots[].ops` + `director_linter --check-actions`, 4 `director_run.mjs` under law A12, 5 `budget_planner.py`
  + `render_costs.json`, 6 `outcome_ledger.json`, 7 `shot_grammar.json` + rank-only `pyiqa`.
  The critic already emits `A-MOTION-TRACK-RETARGET` and `A-REFRAME-90`, so 1.2 and 3 are each half-built:
  the verdict exists, the applier does not.

## Order, cost and what each phase buys (our real units: 85 s still pass, 72 min full render)
| phase | effort | full renders spent | buys |
| --- | --- | --- | --- |
| 1 debts | 1–2 days | 1 (face A/B) + 1 (final) | the mouth moves and is *measured*; motion contract ready; suite trustworthy |
| 2 verdict | 1 day | 0 (stills only) | one number + one defect per shot, forever reproducible |
| 3 ops/actions | 1 day | 0 | the director can *act*, not just complain; no orphan advice |
| 4 loop | 2 days | 1 per run | prompt → master; the human leaves the inner loop |
| 5 economics | 0.5 day | 0 | nobody burns a night learning the cost |
| 6 memory | 1 day | 0 | the studio improves between films, not inside one chat |
| 7 taste | open | 0 | style evolves on evidence |

## Non-negotiables while we climb (they are already law, restated as guardrails)
1. No AI-generated imagery plates. The film is real-time rendered; `look_forensics` exists so that claim
   stays *measurable* rather than asserted.
2. Contracts are frozen per film: 1,380 frames / 46.00 s / the verbatim 79-word Roman-Urdu script /
   5 caption beats / Zero-Box typography. An agent may revise a shot, never the contract, and never by
   trimming a master to please a metric (§2 of reference 15).
3. Same seed ⇒ same frame. Anything non-deterministic (live cloth, live sim, live model calls) is baked
   to a committed track first; `test_face_tracks.py` proving byte-reproducibility is the template.
4. Stills are the design surface; `exports/` is gitignored; heavy artifacts stay out of Git (128 MB
   patchset cap) and ship via Drive.
5. A gate that can silently skip is worse than no gate: every skip names the artifact and the restore
   command.
