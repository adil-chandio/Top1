# V16.0 → TABAHI-GRADE — Forensic Audit & Ascension Ladder

**Date:** 2026-12-02 · **Branch:** `arena/c96cbb6c-top1` · **Status:** V16.0 shipped this session, **V16.1 hardening shipped this session**, horizons H2–H5 open.

This is not a victory lap. It is a microscope on the studio we just declared "invincible", followed by
the research that says what "invincible" actually costs.

---

## 1. Verdict: are we at the level we want?

**No. We are at ~5.5/10 against a 9.5 target.** V16.0 was a strong *doctrine* and a mediocre *system*:
the laws were written before anything could enforce them. The honest per-axis score:

| Axis | Score (was → now) | Evidence |
| :--- | :--- | :--- |
| Creative doctrine (Tabahi / NegX / chaos) | 9.0 → 9.0 | `references/12`, exemplar plan, 8 worlds |
| Determinism | 6.0 → 6.0 | seeded PRNG + parity tests exist, but **nothing in the render path imports it** |
| Plan verification (anti-lie) | 3.0 → **7.5** | invented evidence used to pass; now machine receipts (V16.1) |
| Vocabulary / contract integrity | 2.0 → **8.0** | every plan violated the documented schema; now canonicalized + enforced |
| Render-pipeline integration | 2.0 → 2.0 | `cli/render_imax_ws.mjs` never reads `director-plan.json` or the seed |
| Visual QA (frame-level judgement) | 3.0 → 3.0 | human `read_file` only; no VLM judge, no pairwise eval |
| Audio/render QA (measured receipts) | 5.0 → 5.5 | `forensic_qa_sdk.py` exists; receipts honest-but-`unavailable` without ffmpeg |
| Autonomy (real agent loop) | 4.0 → 4.0 | `autonomy` is a *declared field*, not a planner→critic loop |
| Provenance / tamper-evidence | 2.0 → 2.5 | plan-level sha256 receipts only; no media manifest, no C2PA-style chain |
| CI enforcement | 3.0 → 3.0 | nightly audit covers thumbnails, not director plans or receipts |
| Anti-clone divergence | 8.5 → 8.5 | 99.41% vs latest, 91.33% worst-of-3 |

"Invincible" was a claim. After this session it is a *partial* claim: everything derivable from the plan
is now machine-proven; everything derivable only from a rendered file is still prose.

---

## 2. Forensic findings (severity × evidence)

### CRITICAL — F1. Invented evidence passed the "Invincible" gate
`"evidence": "Trust me bro, the physics is fine, definitely 99.9% correct."` cleared V16-06 because the
check was `len(evidence) >= 12`. The gate that was supposed to end self-reporting was itself self-reported.
**Fixed (V16.1):** `gate_receipts.py` — sha256-bound receipts that must match a metric *recomputed from the plan*.

### CRITICAL — F2. The documented schema was fiction
Nothing validated `director-plan.schema.json`. Real plans used `HARD_CUT_ON_ACTION`, `high_angle`,
`overhead_90`, `dof_mode: "moderate"`, `MATCH_CUT_GEOMETRY`, `LOOP_SEAM_MATCH`, `SPACE_3D_4`,
`OCCLUSION_WIPE_NATURAL`, and **25 shots had no `pov_mode` at all**. A plan could say
`shot_size: "ULTRA_WIDE_MEGA"` and still pass all 32 checks.
**Fixed (V16.1):** `plan_contract.py` — normalizes known legacy spellings (reported as
`normalized_aliases`), then hard-fails any token the renderer cannot consume (`CONTRACT-01..08`).

### HIGH — F3. V16 is not connected to the renderer
`grep -r "v16_chaos_engine\|evalChaosField\|computeNegxComposition" tools/monarch-v6-imax-sdk/cli` → **0 hits**.
The seed, the entropy curve, the NegX band and the Tabahi fragments are validated in JSON and then ignored
by the code that draws pixels. The law exists on paper only until H2 lands.

### HIGH — F4. Gates that need media cannot be proven here
`which ffmpeg ffprobe` → nothing in this sandbox. `probe_media()` therefore reports
`{"status": "unavailable"}` instead of inventing numbers — correct behaviour, but it means
`audio_loudness` and `decoded_mp4` stay `attested` until a real render host produces receipts.

### HIGH — F5. "Autonomy" is a field, not a loop
`autonomy.decisions_made` is prose. There is no planner→generator→critic cycle that *rejects* a weak plan
and rewrites it. The studio still depends on one human (me) doing the loop by hand.

### MEDIUM — F6. Chaos is sampled per beat, not per frame
`entropy_curve` is one scalar per beat. Between beats, nothing constrains the field; a 3.4s shot could
in principle free-fall from 0.72 to 0.95 with no declared ramp. A 4 Hz sampled budget is the fix.

### MEDIUM — F7. NegX is enforced only for `9:16`
`if negx.enabled !== false and fmt == "9:16_short"` — landscape (`16:9_long`) documentaries get no
composition law at all. The band math is format-agnostic; only the guard is missing.

### MEDIUM — F8. Determinism stops at the PRNG
`seededUnit` mixes seeds with a float multiply (`* 0x9e3779b1`) before `>>> 0`, which loses bits above
2^53. `evalChaosField` is stable, but physics (`240 Hz cannon-es`), float accumulation in the compositor
and GPU `sin/exp` differences across SwiftShader/ANGLE are unproven. "Same seed" ≠ "same pixels" yet.

### MEDIUM — F9. No negative-space proof at the byte level
NegX is proven on a 3D anchor's projection. Nobody checks the *rendered* frame — no luminance-mask or
edge-density measurement of the left third. The law can be satisfied in math and violated on screen.

### MEDIUM — F10. No VLM/vision judge in the loop
Every "visual microscope" pass is a human reading a PNG. Research is unambiguous that model verdicts are
*evidence, not ground truth*, and that **pairwise** judging is far steadier than absolute scoring
[3](https://www.forasoft.com/learn/ai-for-video-engineering/articles-ai/eval-rigs-llm-as-judge-for-video);
specialised small judges (VideoJudge 3B/7B) beat much larger general models
[3](https://www.forasoft.com/learn/ai-for-video-engineering/articles-ai/eval-rigs-llm-as-judge-for-video).

### LOW — F11. Receipts are Python-only
The JS runtime can read a plan but cannot verify a digest (no sync SHA-256 in the worker). CI must own
receipt verification; the worker trusts the file it was handed.

### LOW — F12. Zero build provenance
No manifest binds `plan → seed → frames → mp4`. C2PA-style chains sign assertions into a manifest with a
SHA-256 hard binding and make edits tamper-evident
[2](https://www.5centscdn.net/blog/what-is-c2pa-content-provenance/); we have nothing equivalent.

### LOW — F13. Anti-clone still token-level
Divergence is Jaccard over declared strings. A plan can rename the palette and keep the same blocking.

### LOW — F14. No CI gate on plans
`.github/workflows/nightly-audit.yml` audits thumbnails. No workflow runs
`director_linter.py --require-v16` or `gate_receipts.py --check`.

### LOW — F15. Test suite has 5 unrelated red tests
`npm test` → 72/77; failures are `desi-3d-*`, `monarch-studio`, `reflector`. Pre-existing, but a red suite
trains everyone to ignore red.

---

## 3. What the rest of the world already solved (research digest)

### 3.1 Determinism + provenance is a solved pattern in VFX
Houdini PDG's production answer: pin every random seed per work item, hash the source scene file, write a
provenance JSON per task, cache by input hash, and re-queue failures instead of re-running everything
[1](https://www.artivoxa.com/how-to-use-houdini-pdg-to-automate-your-entire-rendering-pipeline/).
Cloud-render practice is blunter: unpinned seeds (`$F`-driven, time-of-day) are *the* reason two workers
produce different fracture patterns, and the mismatch only surfaces after the render lands
[5](https://superrendersfarm.com/article/houdini-cloud-rendering-vfx-simulation-deep-dive-2026).
→ **Our `chaos_seed` is the right instinct; a `render_manifest.json` with a plan hash, seed hash and
per-chunk frame hashes is the missing half.**

### 3.2 Verification must be measured, not judged
The broadcast-QC stack is boring and exact: `blackdetect`, `freezedetect`, `silencedetect`, `signalstats`,
`idet`, `ffprobe -count_frames`, and `ebur128`/`loudnorm` for LUFS + true peak
[2](https://metavert.io/video-quality-control). Community tools wrap exactly this into JSON verdicts —
`video-qc-mcp` exposes black/frozen/silence/loudness checks to an agent with a "ready/not ready" verdict
[1](https://github.com/walid-111/video-qc-mcp); `video-qc-tools` gates on `-14 LUFS ±1` and `-1 dBTP` with
non-zero exit codes [4](https://github.com/shupp/video-qc-tools). Jenkins' write-up shows the two-pass
`loudnorm` recipe (`linear=true` only when LRA/TP allow it) and a JUnit-style QA stage that fails the build
[5](https://www.jenkins.io/blog/2026/11/02/gating-video-renders-on-loudness-and-format/).
→ **Our `forensic_qa_sdk.py` already measures; it just never emits a receipt the linter can eat.**

### 3.3 Agents need an evaluator, not a vibe
Anthropic's workflow catalogue: **evaluator-optimizer** (generate → critique against explicit criteria →
regenerate) is the pattern for measurable refinement, and every loop needs a hard stopping condition
[1](https://www.anthropic.com/research/building-effective-agents). The known failure mode is the
*refinement loop* — evaluator rejects forever, cost unbounded — mitigated by an iteration cap and a
marginal-improvement detector [3](https://buildingeffectiveagents.com/patterns/evaluator-optimizer/).
Self-Refine/CRITIC add the key twist: swap self-feedback for **external verifiers** (tests, type
checkers, calculators, domain probes) wherever they exist [5](https://aiengineeringfromscratch.com/learn/agent-engineering/self-refine-and-critic).
→ **Our linter IS the verifier. What is missing is the loop that reads its output and repairs the plan.**

### 3.4 Vision judges: pairwise, rubric'd, and never trusted alone
VLM judges overestimate (scores clustering near 4.0/5), inherit position/verbosity/self-preference bias,
and vary with how many frames they see [4](https://www.alphaxiv.org/abs/2503.05977). Practical guidance:
pairwise comparisons beat absolute scores, "mixture of judges" beats one judge, and a model's verdict is
*evidence, not ground truth* [3](https://www.forasoft.com/learn/ai-for-video-engineering/articles-ai/eval-rigs-llm-as-judge-for-video) [2](https://metavert.io/video-quality-control).
→ **Use a VLM only as a *triage* layer that names suspicious frames for a human, with a strict rubric and
blind pairwise A/B against the previous episode.**

### 3.5 Retention: what the numbers actually say (all vendor data — treat as directional)
- The scroll decision lands inside ~**1.3 s** (Meta 2025 attention study, 12M Reels impressions) and
  drop-off is steepest before second 3 [4](https://blog.mean.ceo/video-hook-retention-statistics/).
- 50–60% of drop-off happens in the first 3 s (OpusClip internal analysis), and Shorts holding past 5 s
  show a ~60% lower swipe rate (Zebracat) [1](https://quickreel.io/blog/clip-hook-length-data).
- Benchmark bands: 3-second hold 60–70% = top 20%; midpoint hold 45–55%; completion 28–38% for ~30 s assets
  [3](https://www.grow-it.se/en/resources/short-form-video-retention-benchmarks).
- Meaningful visual shift every **2–3 s**, not a jump-cut every 2 s; captions/on-screen text correlate with
  ~18% more watch time [1](https://quickreel.io/blog/clip-hook-length-data) [5](https://clip-forge.io/blog/vertical-video-retention-editing-playbook-2026).
→ **Our V16 `1.0s micro-dopamine` + `2.2–3.8s` perspective shift is aligned. What we lack is a
`hook_scorecard` that *measures* the first 3 s of the actual render against these bands.**

### 3.6 Provenance: C2PA is the reference design, not the requirement
Manifest = assertions + claim + signature; hard binding is a SHA-256 over the asset; 2.3 signs at CMAF
segment level; durable credentials survive metadata stripping via watermark/fingerprint
[1](https://spec.c2pa.org/specifications/specifications/2.4/guidance/Guidance.html) [5](https://irdeto.com/blog/extending-trust-into-live-video-with-c2pa).
Two honest caveats worth printing in our own docs: C2PA is **not AI detection**, and absence of credentials
is **not** proof of fakery [2](https://www.5centscdn.net/blog/what-is-c2pa-content-provenance/).
→ **We don't need signing keys. We need the *shape*: a manifest that lists plan hash, seed, renderer
version, frame hashes, and QA receipts, so a claim can be re-derived instead of believed.**

---

## 4. The ascension ladder (H1 done, H2–H5 ordered by leverage)

| Horizon | Deliverable | Acceptance test | Why it moves the needle |
| :--- | :--- | :--- | :--- |
| **H1 (done today)** | Contract + machine receipts | `director_linter.py --require-v16` rejects invented evidence, unknown vocabulary, stale receipts | Kills the two biggest lies in the studio |
| **H2 — render binding (next)** | `render_manifest.json`: plan sha256, seed, renderer version, per-chunk frame count + frame hash; `render_imax_ws.mjs --plan <plan>` reads `chaos_seed`, `negx`, `tabahi_event`; worker recomputes the same field the linter validated | A re-render of chunk 3 on a second machine yields the same manifest hash | Turns the law into pixels; PDG's core lesson |
| **H3 — measured media receipts** | `probe_media` → receipts for `audio_loudness` + `decoded_mp4` (`ffprobe -count_frames`, `ebur128`, `blackdetect`, `freezedetect`), CI workflow that fails the build | A file that is 0.6 LU hot or has a 1.1 s freeze fails CI with a named receipt | Broadcast-grade QC is solved; we just aren't plugged into it |
| **H4 — evaluator-optimizer autonomy** | `plan_critic.py`: linter output → structured critique → 2-round repair loop with iteration cap + marginal-improvement detector; plan only leaves `draft` when zero errors | A deliberately broken plan is auto-repaired to 0 errors / 0 warnings in ≤2 rounds, or escalated with a named blocker | This is what "autonomous" actually means |
| **H5 — visual + hook judge** | Frame triage: stratified frame sample → strict-rubric VLM judge (triage only) → human confirms; blind pairwise vs previous episode; `hook_scorecard` measuring the first 3 s (first-frame salience, type legibility, motion onset) | Judge flags ≥1 real defect per 3 films that the human missed, and never blocks a clean render | Model verdicts as evidence, never truth |

Parallel (cheap, high value):

- **H2b — seed hash hardening:** replace float-mixed seeds with integer `Math.imul` mixing (or xoshiro128**), add a cross-engine stream test with 10k samples.
- **H2c — per-frame entropy budget:** sample the curve at 4 Hz, assert no sample inside a protected window > 0.20 and no inter-beat jump > 0.35 without a declared ramp.
- **H2d — NegX on the frame, not the math:** luminance/edge-density mask of the left 26% on 3 sampled frames per shot.
- **H2e — landscape NegX:** enable the band check for `16:9_long` with its own band (e.g. 0.60–0.78, rest ≥ 18%).
- **H3b — CI workflow** `plan-gates.yml`: lint all `projects/*/director-plan.json` + `--require-v16` for new ones + `gate_receipts.py --check`.
- **H4b — prompt-injection-proof critic:** critic reads only structured metrics, never the plan's prose, so a plan cannot talk its way out of a failure.

---

## 5. What changed in this session (shipped, tested)

| Change | File | Evidence |
| :--- | :--- | :--- |
| Canonical vocabulary + contract enforcement | `validators/plan_contract.py` | rejects `ULTRA_WIDE_MEGA`, 900 mm lens, out-of-range eye trace, missing `pov_mode` |
| Legacy spellings normalized (not silently accepted) | same | 26/23/21/21 aliases rewritten across the four exemplars, reported in the summary |
| Schema drift repaired | `examples/01..03` | 25 shots gained the required `pov_mode`; `loop_seam_match` added to the canonical enum |
| Machine receipts | `validators/gate_receipts.py` | sha256 digest + recomputed metric; catches tamper, staleness, "attested" lies, missing receipts |
| Linter integration | `director_linter.py` | contract runs before the 32 checks; receipts run inside V16-06 |
| Four gates now machine-proven | `examples/04` | `optical_min_margin_ratio 1.1125`, `negx_worst_rest_pct 29.59`, `entropy_peak 0.96`, `vacuum_max_entropy 0.0`, `tabahi_energy_j 6391.6`, `tabahi_fragments 64` |
| Honest media probe | `gate_receipts.probe_media` | returns `unavailable` + reason instead of a fake pass when ffmpeg is absent |
| Tests | `tests/test_director_producer_os.py` | 21 tests green (5 new V16.1 tests), 8 Node SDK tests green |

**Still red on purpose (documented, not hidden):** media receipts (H3), render binding (H2), VLM judge (H5),
autonomy loop (H4), and 5 pre-existing unrelated test failures (F15).

---

## 6. The Tabahi test (what a copycat still cannot do)

1. Re-derive our numbers from our plan without believing a sentence (`gate_receipts --check`).
2. Reproduce our dust field pixel-for-pixel from a seed (H2 will make this literal).
3. Claim a gate they cannot measure: machine-computable classes refuse `attested`.
4. Reuse our world: anti-clone divergence blocks the palette, topology, prop and hook in the same channel.
5. Fake a collapse twice: the Tabahi budget is one event, enforced by fragment count, mass, restitution and beat.
6. Hide the hero under type: NegX reserves the −X third before typography is allowed to exist.
7. Ship a 16:9 film under 9:16 law: the band math exists; flipping it on is one line (H2e).
8. Say "trust me" — the only surviving prose is on four gates that *cannot* be computed without a render,
   and those are labelled `attested` in the report, never disguised as proof.

That is the difference between a studio that *says* invincible and one that can be **audited**.
