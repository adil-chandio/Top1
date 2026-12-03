# 17 — The Verdict Engine: measured defects, priced actions, and the hygiene that keeps them honest

Files this law governs:
`tools/director-producer-os/validators/frame_critic.py`, `tools/director-producer-os/catalog/fix_actions.json`,
`tools/look_forensics.py` (`defect_severities`, `scorer_sha`), `tools/director-producer-os/tests/test_frame_critic.py`.

Status: shipped 2026-12-03 (roadmap reference 16 Phase 2). 16 plates scored, `projects/<slug>/critic.json` is the artifact.

---

## A13 — A verdict is a number, a name, and a command

Every finding the studio emits must carry all three, or it is not a finding:

* **number** — `score` 0–100 per plate, `penalty = Σ (rule weight × severity)`;
* **name** — `top_defect`, chosen as the defect with the largest *weight × severity*, not the largest ratio;
* **command** — `next_command`, the `run` string of the first suggested action, copied verbatim from
  `catalog/fix_actions.json`.

Enforced structurally, by exit code, not by review:

| condition | exit | why it is fatal |
| --- | --- | --- |
| a rule names an action id absent from the catalog | 3 | an uncatalogued action has no gate and no cost — it is a wish |
| a rule lists a cheaper action after a costlier one | 4 | an agent with time for one move must end up doing the free one |
| nothing to score (no plates, no baseline) | 2 | refuses, and names `A-LOOK-BASELINE-SNAPSHOT` as the first action |
| 0 | green | `critic.json` written atomically |

`cost_stills` / `cost_full` are the reason this exists: the difference between a 85 s stills pass and a
72 min master render is the difference between iterating twelve times and iterating once. An action whose
`reversibility` begins with `CONTRACT` (`A-RE-MASTER`) is never listed in `actions` — a broken seam is
reported in `contract_actions` so the bill is visible but is never disguised as a cheap fix.

## A14 — One ruler, shared

`frame_critic` must not contain a threshold of its own for anything the look scorer already measures.
Both call `look_forensics.defect_severities(row, anchor)`. The first draft of the critic kept its own
copy of the band comparisons and immediately began disagreeing with the look table about S08. When the
verdict engine and the gate can print different numbers for the same PNG, both become opinions.

The same rule applies to *grading*: `FLAT_MIDGROUND` on 15 of 16 plates at binary severity produced 11
tied scores at 74.0 and a "fix this one first" column that was dictionary order. Severity is
`clamp(distance outside the measured band / the band's own width)`, so the ranking is continuous and
reproducible, and it now reproduces the hand-verified order (S08 first; the empty-wall wides S11/S12/S13
and the S13 workshop last).

## A15 — Baselines carry the fingerprint of the ruler that wrote them

`look-baseline.json` (and any `--json` output) is written with `scorer_sha` (hash of `look_forensics.py`
+ `natural_anchors.json`) and `anchors_sha` separately. Consequences:

* a baseline whose `scorer_sha` differs is **refused** (`exit 1`, "every comparison below is between two
  different questions — re-snapshot"), not silently reinterpreted;
* a baseline with no `scorer_sha` prints `unversioned` and is trusted but flagged — that is the state
  every file written before this law was in force;
* `anchors_sha` alone distinguishes "the metric moved" from "the reference corpus moved".

This is not theoretical. Changing the `HIGHLIGHT_CLIP` denominator (`20·(c−p99)/(1−p99)` → `c/0.01`,
because a 15 % blown wall was scoring a *fraction* of the severity of a 0.5 % one) left every pixel
statistic identical and moved `cgi_risk_mean` by 0.6 — which the corpus drift gate compares across
baselines with a 15-point threshold. A re-weighting that changes a verdict must be an event, not a drift.
**After any edit to `look_forensics.py` or `natural_anchors.json`, re-snapshot every
`projects/<slug>/look-baseline.json` while its plates are on disk:**

```bash
/home/user/Top1/.venv-look/bin/python tools/look_forensics.py exports/<slug>/stills --glob 'S*.png' \
    --snapshot --json projects/<slug>/look-baseline.json
/home/user/Top1/.venv-look/bin/python -m pytest tools/test_look_forensics.py \
    tools/director-producer-os/tests/test_frame_critic.py -q
```

## A16 — Writers of committed artifacts are atomic

`open(path, "w")` truncates *before* anything is computed. While this file was being written, a `NameError`
inside the `json.dump(...)` of the new `scorer_sha` field left `projects/the-stick-paradox/look-baseline.json`
at **0 bytes** — a committed reference artifact, destroyed by one wrong identifier in the writer. Every tool
that overwrites a tracked artifact therefore writes `path + ".tmp"` and `os.replace(...)`s it
(`look_forensics.py`, `frame_critic.py`). A half-written verdict file is worse than none, because the next
agent reads it as ground truth.

## A17 — A gate that can silently skip is worse than no gate

`pytest tools` was red on 9 tests for months, all of them either "the artifact is not in this sandbox"
(`/exports/` and `/tmp/v6_long` are gitignored/wiped by design) or "the test targets an API the module no
longer has". Red-by-default is how a real regression hides. Now:

* `tools/monarch-cockroach/long_v6/test_long_v6.py` skips per-gate, naming the missing file and the three
  commands that rebuild it;
* `tools/research-agent/tests/test_outlier_scan.py` is guarded on `hasattr(outlier_scan, "FixtureFetch")` —
  it will un-skip itself the day the fixture seam returns;
* `frame_critic` treats missing data as a *finding* (`SEALED_MOUTH`, `NO_LOOK_BASELINE`, `NO_SEAM_MEASUREMENT`,
  `NO_MOTION_TRACK`), never as a reason to say nothing. A film that has speech but no `face-tracks.json`
  must be told so, at 30 points.

Baseline for honesty: **97 passed, 16 skipped, 0 failed** on `tools/` (2026-12-03).

---

## What the fixtures taught us (read before writing another synthetic-plate test)

The acceptance test plants three defects in 640×360 luma PNGs and demands the critic name them:
a gradient wide (`FLAT_MIDGROUND`, `flatness_lit = 1.0`), the same gradient with a 260×140 patch pinned
to 255 (`HIGHLIGHT_CLIP` + `FLAT_MIDGROUND`), and a blown patch on a *textured* plate — that last one is
the only fixture that isolates clip, and it is what proves defect→action routing instead of just
defect→defect.

Two findings worth keeping:

1. **You cannot plant "plastic" by blurring synthetic noise.** Measured: one 3×3 box blur on a fractal
   field moved `beta` **up** (1.49 → 2.41) — blurring raises the MSCN kurtosis of a self-similar field,
   the opposite of the real-world tell. The plastic-vs-flat separation is therefore asserted directly on
   `defect_severities` with numbers, not through pixels. Plant the *claim*, not a proxy you hope behaves like it.
2. **A synthetic "photographic" control legitimately fails the band.** The fractal plate scores
   `SPECTRUM_OFF_BAND` at 1.0 (`alpha` 4.12 vs `p90` 3.63) because it has micro-texture and no edges.
   That test is kept *as a guard*: if it ever passes, the anchor corpus changed and every past verdict
   needs re-reading.

## Actions the catalog currently knows

`A-MIDGROUND-TEXTURE`, `A-JAW-DEFORM`, `A-MOTION-TRACK-RETARGET`, `A-REFRAME-90`, `A-SHADOW-TEXEL`,
`A-GRADE-RELAX`, `A-CLIP-ROLLOFF`, `A-SPLAT-PLATE`, `A-FACE-TRACK-BUILD`, `A-LOOK-BASELINE-SNAPSHOT`,
`A-SEAM-MEASURE`, `A-RE-MASTER`. The critic prints which ones no rule can currently emit
(`catalog_actions_no_rule_emits_them`) so the catalog cannot quietly rot into decoration — today that is
`A-GRADE-RELAX` (blocked by `A15`/seam headroom, operator-only by design) and `A-SPLAT-PLATE`
(still gated on the reference-16 P1 WebGPU question).

## A18 — A loop is engineered, not hidden under black

Discovered while rendering the 10 s showcase (`projects/verdict-wall/`, 300 frames @ 30 fps). The
first cut closed with a fade to black, and `measureLoopSeamMAE` reported 0.47 - a flawless seam,
achieved by making both ends a black rectangle. `verify_imax_mp4` then failed it:

    AssertionError: Black/dropped frame detected! min_luma=0.01        # the gate is mean luma > 8.0

The two gates are not in conflict, they are the same demand twice: a loop must be *continuous*, and a
black frame is not a picture. So the fix is not a lower threshold and not an exception flag:

1. the fade floor moved to a **visible dark room** (`EXPOSURE 0.44 + 0.56·FADE`, `dim0 0.20 + 0.80·FADE`),
   which passes `min_luma` on its own merits (darkest frame 12.2);
2. the last 28 frames now **replay the first 28 backwards**, so frame 299 and frame 0 are one frame of
   camera motion apart by construction instead of by luck - seam MAE 0.466 with the picture fully lit.

Two side effects worth remembering, because both were invisible until a gate caught them:
* the `lit` term for a plate must be a **band** in front of the lens, not a distance falloff - otherwise
  the frame where the camera crosses a 1.02 m emissive plane is a blown white wall (that is what the
  0.01 `min_luma` frame was, before the fade: `clip_ratio` saturating on a plate at 40 cm);
* the loop's start and end must use the **same** exposure envelope function, or the "invisible" seam is
  just a brightness jump. `FADE(f)` is one function used by both, which is the only reason 0.466 means
  anything.

`tools/loop_seek.py` classifies a seam as *invisible / searchable / drift / content step*; that taxonomy
is what made this failure legible in one number instead of an argument. For reference, the shipped film's
master measures 4.964 against a 6.0 ceiling; the showcase measures 0.466 (in-page) and both pass.

## A19 — a lit-object law means the object *is* the light: never leave a diffuse term on top of it

Zero-Box says every word lives on a lit surface. The corridor obeyed that and still failed, in a way
no in-page test could see: the plates measured `clip_ratio 0.94 %` of the frame (house ceiling 1 %) with
mean luma ~220 while the still they display has mean luma **127**. The material was

    color '#ffffff', roughness 0.66, emissive '#c8d2e0', emissiveMap <the still>

so the image was being added to the room's own lighting instead of replacing it. Three consequences, all
measured in the render, none of them visible in the source:

* a backlit plate wants `color '#000000', roughness 1.0` and emissive white - the *only* light on it is
  the picture. `clip_ratio` went 0.94 % → **0.000 %** and the frame's own tones survived;
* the material's own emissive colour must be neutral: a bluish `#c8d2e0` multiplies the still and is a
  grade you did not intend to author;
* a floor "spill" patch that reads as *architecture* in a still is the brightest object in a moving frame:
  0.55 → 0.20 opacity and 2.2×3.0 → 1.5×2.0 m, or it becomes the white blob every eye lands on.

Distance law, not a switch: `30 / (30 + d²)` with a pass-through cutoff. The first pass used a smoothstep
over an approach window, which lit every plate inside 9 m equally - the corridor became two walls of
blank white card, i.e. exactly the contact-sheet failure the 4×4 grid got rejected for. Depth is read
from falloff; a gallery that is evenly lit is a grid.

Finally: an emissive mesh whose intensity is 0 is **still visible**, because its `map` catches the room.
Fading the title's `emissiveIntensity` to 0 left a grey "THE VERDICT ENGINE" floating mid-corridor;
unlit diegetic type has to be `visible = false`, not dimmed.

## A20 — a set has to exist before it can be lit: the room was 7 m wide and the plates were at 0.92 m

The corridor film spent a long time rendering "objects floating in a black void". The cause was not
lighting at all - it was geometry: the side walls were built at `x = ±3.5` while the slabs were mounted
at `WALL_X = 0.92`, so every plate hung in the middle of a room five metres wider than its own wall.
Nothing in front of a wall is "mounted", and a lamp with nothing to graze has no falloff to show.
Pulling the walls to `x = ±1.30` - so the outer edge of a swung slab lands within a centimetre of the
plaster - did more for the look than every exposure change put together, and it also fixed the depth cue:
a narrow room gives the lens a vanishing line, which is what "gallery" actually means.

Same class of bug, two more instances found the same day:
* the ceiling was at `y = 4.2` while the travelling spot sat at `y = 3.55`: the lamp was *inside* the
  room and the ceiling was above it - fine - but when the ceiling dropped to 3.1 the spot ended up over
  it, and the walls went black again. Any time a ceiling moves, every light height in the file is now
  re-read, not assumed.
* `loadPlate` assigned `plateMat.map` only. A `MeshStandardMaterial` with `color: '#000000'` and no
  `emissiveMap` shows *nothing* in its emissive term and nothing in its diffuse term - which is how a
  "fixed, no longer clipping" render came back as uniformly white slabs (the white was the uniform
  `emissive` colour, not the picture). A lightbox needs the still in `emissiveMap`; the `map` is then
  redundant except for grazing light. Check the *channel*, not just the intensity.

## The 10 s showcase, shipped and measured

`exports/verdict-wall/The-Verdict-Engine-V1.mp4` — 300 fr @ 30 fps, 1080×1920, h264 High yuv420p(tv,
bt709) + AAC-LC 48 k, +faststart, 8,074,216 B. `verify_imax_mp4` on the delivered file:

| gate | value | ceiling/floor |
|---|---|---|
| `decoded_frames` | 300 | exactly 300 |
| `min_luma` | 9.90 | > 8.0 |
| `aba_spikes` | 0 | 0 |
| `loop_mae` | 0.515 | ≤ 6.0 |
| `lufs` / `true_peak_dbfs` | −15.1 / −2.8 | −14 nominal / ≤ −1 |

`tools/loop_seek.py` on the same file: `verdict "invisible: under the ~2.0 threshold, ship it"`,
`gain_vs_current 0.0` (frame 299 is already the best possible tail; frame 1 would buy 0.2645 → not worth
a cut), `midpoint_mae 37.35` — i.e. the seam is 76× quieter than a random frame pair, which is the number
that proves the loop is engineered rather than merely dark. Per-frame `clip_ratio` on decoded frames at
45/120/195/252/288: **0.0000 %** on all five.
