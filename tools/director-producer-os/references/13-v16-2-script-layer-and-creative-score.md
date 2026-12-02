# Reference 13 — V16.2: The Script Layer & The Creative Score

> **Why this reference exists.** Until V16.1 the Director-Producer OS could prove a plan was *legal*
> (contract, receipts, alphabet, chaos, NegX, anti-clone) — and still ship a film with **no script at all**.
> All four exemplar plans carried camera, entropy and gates, but not one spoken line.
> V16.2 closes that hole: a plan is not a film until somebody speaks, and legality is not quality.

---

## 1. The three rungs (say this to any producer)

| Rung | What it means | Proof required | Status in this repo |
| --- | --- | --- | --- |
| **Kaghaz** (paper) | A plan exists: world, camera, entropy, gates, receipts. No words, no pixels. | `director_linter.py` 0/0 + `gate_receipts.py --check` | **Done** (V16.1) |
| **Film** (script) | Every spoken line is written, owned by a shot, time-fitted, and honest about what it claims. | `script_coverage.py` SCRIPT-00..07 clean | **Done** (V16.2) |
| **Studio** (score) | The plan is judged, not just checked: hook, claims, stakes, visual proof, novelty, pacing, sound, rewatch, packaging. | `dpos_score.py` ≥ 78, ideally ≥ 88 | **Done** (V16.2) |
| **Screen** (pixels) | A real MP4 exists and is measured (`ffprobe`, `ebur128`, `blackdetect`). | `render-v6-imax.yml` + `probe_media()` receipts | **Not wired to DPOS** (H2/H3) |

An honest one-line answer to "script diya to video kis level par hogi?":
**plan level 8/10, script level 7–8/10, screen level 2/10** — because DPOS still hands off to a renderer
that has never been run from a DPOS plan inside this sandbox.

---

## 2. The script block (`plan.script`)

```json
"script": {
  "language": "roman_urdu",
  "voice_direction": "Low, dry, documentary. Never excited.",
  "lines": [
    {
      "line_id": "L01",
      "t0": 0.4, "t1": 3.4,
      "text": "Yeh pul aaj bhi khara hai. Iska aik pier nahi hai.",
      "shot_id": "S01",
      "claim_class": "observed",
      "claim_note": "Existing bridge in frame; missing pier is a documented repair."
    }
  ]
}
```

Rules that are enforced, not suggested (`validators/script_coverage.py`):

| Code | Law |
| --- | --- |
| `SCRIPT-00` | A V16 plan **must** carry `script.language`, `voice_direction` and ≥ 1 line. |
| `SCRIPT-01` | Shape and ids: language + voice_direction present, unique `line_id`, `t1 > t0`, nothing past `duration_s`, no overlapping lines, every line has text. |
| `SCRIPT-02` | Every line is **owned by a shot** (`shot_id` must exist) *and* its whole span is covered by that shot (± 0.25 s). An unowned line is a line the renderer will drop; a line spilling past its shot is a cut the voice will fight. |
| `SCRIPT-03` | The film must actually be spoken: `coverage_pct ≥ 70%` of `duration_s`. Silent spectacle is a screensaver. |
| `SCRIPT-04` | `claim_class` ∈ {`observed`, `inference`, `illustration`, `opinion`, `fiction`, `myth_rupture`} **and** a `claim_note` ≥ 12 chars explaining the basis. This is the Epistemic Ledger, now enforced per line instead of per film. |
| `SCRIPT-05` | Natural `1.000x` speech only: **1.8 – 4.2 words/second**. Faster means the VO was time-compressed to hide bad writing; slower means dead air. |
| `SCRIPT-06` | The first spoken line lands by `producer_brief.hook_lands_within_s` (+0.25 s). A silent opening is a scroll. |
| `SCRIPT-07` | **Zero speech** inside `sound_dramaturgy.protected_hud_free_climax_windows_s`. The Villeneuve vacuum is a real vacuum. |
| report | `coverage_pct` (spoken seconds ÷ plan duration), `words`, `words_per_second_avg`, `claim_mix`, per-line table. |

Legacy (pre-V16) plans are checked in **report-only** mode: `validate_script(plan, require=False)` never errors,
but it does print the truth about how much they actually say (the V12 exemplars run ~50 score with no script).

---

## 3. The creative score (`validators/dpos_score.py`)

Legality is table stakes. `score_plan(plan, anti_clone)` returns a deterministic 100-point judgement:

| Axis | Max | What earns it |
| --- | --- | --- |
| Hook | 15 | hook by 1.8 s, `opening_hook_grammar` present, first line `observed`/`inference` |
| Claims | 15 | claim mix spread across classes, every note long enough, low `opinion` share |
| Stakes | 15 | `core_viewer_feeling_at_end` + stakes stated in `producer_brief` |
| Visual proof | 15 | cross-section / scan wave / evidence dossier beats present and mapped to shots |
| Novelty | 10 | anti-clone divergence vs latest fingerprint (≥ 65 legal, ≥ 80 scores full) |
| Pacing | 10 | median shot ≥ 2.0 s, no shot > 6.5 s, escalation cadence ≤ 2.5 s |
| Sound | 10 | binaural/foley plan, vacuum window declared, LUFS target |
| Rewatch | 5 | `rewatch_gain` ≥ 2 details + loop or payoff |
| Packaging | 5 | title 12–70 chars, thumbnail prompt, first-frame promise |

Verdicts: **MONARCH ≥ 88**, **PRODUCTION_CANDIDATE ≥ 78**, **DRAFT_PLUS ≥ 65**, below that `DRAFT`.
`repair_order` lists the axes that lost the most points, biggest first — fix in that order, never by taste.

Run it two ways:

```bash
python3 tools/director-producer-os/validators/dpos_score.py projects/<slug>/director-plan.json
python3 tools/director-producer-os/validators/director_linter.py projects/<slug>/director-plan.json \
  --require-v16 --min-score 78
```

`--min-score` turns taste into a gate: a plan that is legal but dull fails.

---

## 4. Packaging (`plan.packaging`)

A film nobody clicks does not exist. The block carries `title` (12–70 chars), `title_variants`,
`caption_language`, `first_frame_promise`, `thumbnail_prompt` (≥ 20 chars of actual image direction)
and `publish_notes`. `CONTRACT-10` rejects a title that is a paragraph or a thumbnail with no direction.

---

## 5. Workflow delta (add these to the 10 steps)

- **Step 3.5 — Author the script before the voiceover.** Write `script.lines` with real `t0/t1` against the shot
  list, classify every claim, then run `script_coverage.py`. Do **not** synthesize audio first and bend the plan
  around it; that is how invented evidence enters a film.
- **Step 3.6 — Score the plan.** `dpos_score.py`; if the verdict is under `PRODUCTION_CANDIDATE`, repair in
  `repair_order` and re-run. Record the final score in `producer_brief` if you like, but the tool is the source of truth.
- **Step 4 — Voiceover** now has exact word timestamps to hit; `SCRIPT-05` guarantees `1.000x` speech, so
  `audio_spatial_v12.py` should not need time-stretching.

---

## 6. What V16.2 still does **not** do

- No render binding: the score never touches a pixel (`H2` in the audit ladder).
- No measured media receipts: `probe_media()` returns `unavailable` in this sandbox (`H3`).
- The `scene_geography` schema drifted from every real plan (plans carry `bounds_xyz_m` /
  `key_light_direction_xyz`, the schema demanded `world_unit_scale` / `screen_direction_rule` /
  `key_light_source_and_direction`). V16.2 repairs the schema to accept **either** naming and adds
  `CONTRACT-09`, which requires *some* motivated key and a real line of action.
- Legacy exemplars 01–03 remain script-less and score ~50. That is honest: they are V12-era teaching plans,
  not producible films. Do not use their score as a benchmark for new work.
