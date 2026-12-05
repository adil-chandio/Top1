# CAMBRIAN GENESIS — GOD-MODE ROADMAP (research only, nothing built)

**What this is:** a forensic gap analysis of the current V3.1 film against measured, sourced
production numbers, and a five-level ladder to "autonomous ultra" — with the exact repos, filters,
thresholds and acceptance tests. No feature is described without a number attached to it.

**Where the numbers come from:** the `vargHQ/skills` repository (MIT, ~380 skill files, built from 480+
sourced findings across Walter Murch, Randy Thom, Ben Burtt, trailer editors, Cinetic, earshot,
OpenMontage, HyperFrames, Timeline-Bench, Netflix/EBU/Spotify specs), plus `gkjohnson/three-gpu-pathtracer`,
the three.js repo, pmndrs/postprocessing, and our own measured output.

---

## 1. The scoreboard: our film vs. the measured craft standard

| What | Standard (sourced) | Our V3.1 | Verdict |
|---|---|---|---|
| **Whooshes per film** | ~2 per launch film; ~85 % of hard cuts have **no** sound of their own (Cinetic) | **13** whooshes, one on every cut | ❌ template-tell |
| **Accents on cuts** | strong accent within a frame of only **4–25 %** of cuts (earshot, 8 films) | **100 %** of cuts hit | ❌ |
| **Impact level** | pro hits sit **13–17 dB** over the quiet bed between beats | measured as part of a constant bed | ⚠️ unmeasured |
| **Riser** | "riser into impact, **once per film**" | 5 risers | ❌ |
| **Cut rhythm** | animated shorts 0.6–2.5 s/shot, median 1.2 s; agents err slow: they cut **0.72×** as often as reference and hold their longest static shot **1.5×** too long (Timeline-Bench) | 12 cuts / 30 s; **longest 3.33 s**; only **1** shot under 1.5 s | ❌ exactly the documented agent failure |
| **Cut placement** | picture cuts **on the word, up to 2 frames early** | cuts are on a 100 BPM grid, not on words | ⚠️ |
| **Music under voice** | duck **6–12 dB** (10 dB default in 300 Hz–4 kHz); WCAG AAA = 20 dB | **never measured** | ⚠️ blind spot |
| **Room tone** | under everything; "AI voices sound fake because the audio is too clean" | bed exists, no measured room tone under VO | ⚠️ |
| **Type tracking** | all-caps **+0.05 to +0.12 em**; labels +0.08–0.12 em | `LOOK.` = 20 px on 74 px = **+0.27 em** (2–5× over) | ❌ |
| **Type entrance** | expo.out, **8–14 frames** | 0.30 s = 9 f | ✅ |
| **Reading speed** | adults read ~**20 chars/s** ≈ 3 words/s sustained | fine (≤5 words/s) | ✅ |
| **Title hold** | 1–1.5 s in title work | end title 28.15→30.0 = 55 f | ✅ |
| **Banding after upload** | must survive a simulated YouTube/X encode (media-judge `libvmaf` banding test) | **never tested** — dark gradients are the #1 banding surface | ⚠️ |
| **Loudness** | −14 LUFS, TP **−1.5**, never above −1 | −14.6 LUFS, −2.6 dBTP | ✅ |

**Read this table as the real answer to "how do we go further":** we are not missing technology, we are
missing *craft calibration*. Every ❌ above is cheap to fix and each one is what makes a piece read as
"made by a template" vs "made by a studio".

---

## 2. Level 0 — what we already have (don't rebuild)

* Deterministic frame-locked direction (`poseAt(frame)`), analytic motion vectors.
* A forensic QA SDK with gates (frames, min luma, ABA, LUFS, TP, vacuum, line spread, hiss).
* A DSP engine that builds music, foley, impacts and captions from the same lock file.
* A one-command headless render pipeline (2 workers, resume, 900 f in ~7 min).

Level 0 is stronger than most agent pipelines. The ladder below only adds what measurably changes
the result.

---

## 3. Level 1 — Craft calibration (hours, highest ROI)

**1.1 Sound economy — the single biggest credibility jump.**
Rebuild the SFX map from "one whoosh per cut" to the measured standard:
- **2 whooshes in the whole film**, on the two biggest scene changes only.
- Hard cuts stay **silent** (85 % rule). The cut itself is the punctuation.
- **One riser→impact** for the finale. The other four become low-passed sub swells (no transient).
- Impact = transient + body + sub, attack starting **30–200 ms before** the cut, body/peak **within
  80 ms**, and the mix **dips 6–12 dB for 0.3–0.5 s before** the hit.
- Max **5 layers** at any moment (Murch); two-and-a-half elements of the same kind blur.
- Room tone at **−18 dB** relative under VO; noise floor under −60 dB.
Acceptance: ear-shot whoosh count = 2, accent-on-cut ratio ≤ 25 %, hit-over-bed ≥ 13 dB.

**1.2 Cut rhythm against the documented agent bias.**
Cut 0.72× less often than reference is *the* known failure. Fix: 3 micro-shots of **8–14 frames**
(0.27–0.47 s) inside the build, one **2.5 s** hold on the reveal, and one **40-frame** `GONE.` hold.
Acceptance: ≥ 3 shots < 0.5 s, exactly one shot ≥ 2.5 s, no shot > 3.6 s, longest-static-shot
duration halved vs V3.

**1.3 Cut on the word (2 frames early), not on the grid.**
Our lock already has word timings — move shot boundaries to `word.t0 − 0.067 s` where a word names the
picture. Acceptance: ≥ 60 % of cuts within ±2 frames of a word onset.

**1.4 Typography calibration.**
Tracking to **+0.08 em** for display caps (74 px → 6 px, not 20 px). Entrance `expo.out` 8–14 f
(keep 9), exit 30 % shorter, hold ≥ 0.5 s. Reading ceiling 20 chars/s. Acceptance: measured em
tracking in range, no card under 0.35 s, contrast ≥ 4.5:1 on the plate.

**1.5 Measure the mix we never measured.**
`music vs voice in 300 Hz–4 kHz` (target 10 dB), `hit-over-bed`, `room tone`, and re-transcribe the
final mix (95 % word match = no masking). Acceptance: all four numbers printed in the QA sheet.

---

## 4. Level 2 — Optics realism (1–2 days, "expensive" look)

These are *photochemical* signatures, not filters. Exact ffmpeg recipes exist in
`vargHQ/skills/footage-effects/references/glow-bloom.md`:

* **Halation** (film base bounce, red-orange, hugs hard highlights):
  knee **0.70–0.95**, σ **4 / 14 px**, tint `#E6401A` (R .9 / G .25 / B .06), stays within ~20 px of
  the edge. Work in `gbrp`, `blend=all_mode=screen`.
* sparingly — a hard red ring around every LED reads as a filter, not film.
* **Anamorphic streak**: σH **140 px / σV 1.5 px**, core σ 10, tint `#5A99FF`, one per act maximum.
* **Lens ghosts / veiling glare**: highlights only, never full-frame haze (milky blacks = amateur).
* **Shutter-angle motion blur**: 180° at 30 fps = 0.5 frame; for strikes **45°** with a 2–4-sample
  accumulation, not a post blur. This is the difference between "blurred" and "fast".
* **Gate weave + film grain**: 1 px sub-pixel drift at 0.3–0.7 Hz, luminance-dependent grain, never on
  the type.
* **Tone map**: move from ACES to **AgX**-style shoulder for the highlights that our abyss keeps
  clipping into.
* **Banding guard**: run the media-judge banding test (simulated upload, `libvmaf`) on the master —
  our dark fog gradient is exactly what bands on YouTube.

Acceptance: halation present on ≤ 5 % of pixels, clipping still 0.00 %, banding test pass.

---

## 5. Level 3 — The renderer leap (days, the actual "god mode")

We render with a **rasteriser**. The reference pipeline in `vargHQ/skills/code-path-traced-film`
renders a **path tracer written in one WebGL2 shader** — SDF characters, analytic grass, area lights
with soft shadows, real DOF, **motion blur for free** (each sample asks for the scene at a different
time), variance-guided denoiser. Measured on an M4 Pro: **0.2–15 s per 1280×720 frame at 20–50 spp**,
a whole 70 s film at 1 h 46 min, and a **33-still contact sheet at 480×270 / 8 spp in 13 s**.

Three ways to take it, in order of risk:

**3a. Hybrid (recommended).** Keep the raster film; path-trace **stills**: the poster, the thumbnail,
the 3 hero frames, all the marketing key art. On SwiftShader a 960×540 still at 128 samples is a
minutes-long background job — perfectly acceptable for stills. Result: a photoreal poster that makes
the film look bigger than it is.
Tools: `gkjohnson/three-gpu-pathtracer` (v0.0.28: SSS, area lights, DOF, denoiser, progressive
accumulation) + `three-mesh-bvh`. Note: current release targets WebGPU; the WebGL2 path tracer lives
in the 0.0.2x line and is the one that runs on our SwiftShader box.

**3b. Full path-traced 30 s film.** 900 frames × ~5–20 s = 1.2–5 h of background render. Feasible as
an overnight job; the contact-sheet loop (33 stills at 480×270 in ~1 min) makes look-dev cheap. This
is the "photoreal procedural film" moonshot and it is genuinely reachable.

**3c. SDF-first rebuild.** Drop meshes: characters as signed distance fields joined with smooth
unions. This is what gives the starter film its clay/diorama solidity, and it removes the low-poly
silhouette that is our weakest art-direction note.

Acceptance for any of these: contact sheet at 480×270, 8 spp, < 60 s; final frame cost budgeted;
resume-safe renderer (`--start/--end`, skip existing frames).

---

## 6. Level 4 — Autonomy: one timeline, many outputs

This is what "autonomous" actually means. The reference architecture is a single file:

```
film.timeline.json      ← shots, beats, word cues, cues/sfx map, captions, grade, variants
   ├── picture.js       → three.js scene + camera (deterministic per frame)
   ├── score.py         → numpy music + foley + impacts (reads the same cues)
   ├── captions.py      → SRT/VTT + burned variants
   ├── grade.ffmpeg     → LUT + halation + grain chain
   ├── judge.py         → metrics gate, rejects the build, prints evidence
   └── deliver.py       → 16:9, 9:16, 1:1 + platform loudness masters
```

Then the two multipliers:

**4.1 An automated critic that gates every build.** We already paid for this lesson: a build that
clipped 6 % of pixels reached the user. Formalise it: `clip% ≤ 0.05`, `black%` within ±5 of the
reference, `ABA = 0`, `LRA ≥ 6`, `TP ≤ −1.5`, `banding = pass`, `legibility ≥ 4.5:1`. A build that
fails never leaves the sandbox. `media-judge` (`vargHQ/skills`) is a ready-made implementation:
it reads **every frame** (not samples), writes timestamps + evidence, and caught **18 of 22** planted
defects on unseen footage.

**4.2 Variant search.** Render 6 cuts at 384×216 / 8 spp, score each on objective proxies
(cut-rhythm deviation, motion entropy at 0.4 s, salience of first 3 frames, text dwell), pick the
winner, then render only that one at 1280×720. Creative A/B decided by measurement, not taste.

**4.3 Format factory.** One timeline → 16:9 master (−14 LUFS, −1.5 TP), 9:16 vertical (safe-zone
captions: 1–3 words, ≥ 0.35 s per cue, 30–40 px body), 1:1, plus 3 thumbnails and a silent-loop
variant whose **last frame matches the first**.

**4.4 Contract tests.** Golden-frame hashes (frame 0/450/899), audio RMS per bus, caption count —
so a refactor that silently changes the film fails CI instead of shipping.

---

## 7. Level 5 — Distribution intelligence (the part everyone forgets)

* First **0.8 s** decides: pattern interrupt before 0.8 s, open loop before 3 s (already in the hook).
* **Loop match**: last frame = first frame; rewatch is the strongest ranking signal.
* **Thumbnail** = the money shot + ≤ 3 words; A/B two thumbnails per upload.
* **Platform loudness**: −14 LUFS for YouTube, −14 for TikTok/Reels (practitioner consensus), keep
  TP ≤ −1 (lossy encode adds peaks — 6 of 7 reference launch films clip after AAC).
* **Banded-gradient-free** masters; H.264 High 8-bit is where banding is born — consider 10-bit
  (yuv420p10le) for the dark-fog film even for YouTube.

---

## 8. The ladder, ranked by (impact ÷ effort)

| # | Move | Effort | What it fixes |
|---|---|---|---|
| 1 | Sound economy: 2 whooshes, silent cuts, 1 riser, room tone | 3 h | the single biggest "template" tell |
| 2 | Cut rhythm: 3 micro-shots + 1 long hold, cuts on words | 3 h | documented agent bias |
| 3 | Type tracking → +0.08 em, exits 30 % shorter | 30 min | reads cheap today |
| 4 | Mix measurement (voice/music band, hit-over-bed) | 1 h | blind spot |
| 5 | Banding test on the master | 30 min | YouTube will find it |
| 6 | Halation + anamorphic streak + shutter-angle blur | 1 day | "expensive" look |
| 7 | Path-traced stills for poster/key art | 1 day | marketing ceiling |
| 8 | Timeline-first compiler (one JSON → everything) | 2–3 days | autonomy |
| 9 | Auto-critic gate + variant search | 2 days | never ship a bad build again |
| 10 | Full path-traced film | 1 week | the moonshot |

---

## 9. Acceptance rubric for "monarch level"

A build ships only if all of these are true, printed on the QA sheet:

| Gate | Threshold |
|---|---|
| Clipping (pixels > 250) | ≤ 0.05 % |
| Black crush (< 10) | within ±5 pp of reference |
| A→B→A flicker spikes | 0 |
| LRA | ≥ 6 LU (≥ 8 for 40 s+) |
| Integrated / True peak | −14 ± 0.5 LUFS / ≤ −1.5 dBTP |
| Whooshes | ≤ 2 |
| Accent-on-cut ratio | ≤ 25 % |
| Hit over quiet bed | 13–17 dB |
| Music under voice (300 Hz–4 kHz) | ≥ 10 dB |
| Re-transcription word match | ≥ 95 % |
| Shots < 0.5 s | ≥ 3 |
| Longest shot | ≤ 3.6 s, exactly one ≥ 2.5 s |
| Cuts within ±2 f of a word | ≥ 60 % |
| Type tracking (caps) | 0.05–0.12 em |
| Text contrast | ≥ 4.5:1 |
| Banding (simulated upload) | pass |
| Loop seam MAE | ≤ 12 |

---

## 10. Honest risks

* **SwiftShader is the ceiling.** Path tracing at 720p on CPU is 1.2–5 h for 900 frames. Fine
  overnight, not fine when iterating. Mitigation: contact-sheet look-dev, hybrid stills, resume.
* **We cannot hear.** Every audio decision must be a number (LUFS, dB over bed, band energy) or a
  person must listen. "Sounds good" is not a gate.
* **Over-correcting into sterility.** The craft numbers describe *what careful people ship*; they do
  not replace taste. Two whooshes is a default, not a law — but 13 is not defensible.
* **Vendor-specific API churn**: `three-gpu-pathtracer` is pre-1.0 and WebGPU-targeted right now; lock
  versions (`three-mesh-bvh` especially), as its own README warns.

---

## Sources

* `vargHQ/skills` (MIT) — `edit-footage-with-code/references/numbers.md`, `video-sound/references/{sfx,mix}.md`,
  `media-judge/SKILL.md`, `code-path-traced-film/SKILL.md`, `kinetic-type-art/references/shared-type-craft.md`,
  `footage-effects/references/glow-bloom.md`, `transition-craft/SKILL.md`.
* Inside those files: Walter Murch (Transom), Randy Thom, Ben Burtt, Derek Lieu, Cinetic, earshot,
  OpenMontage, HyperFrames, Timeline-Bench (arXiv 2609.35143), TempGlitch (arXiv 2605.21443),
  SynFlash (arXiv 2603.17374), Panickssery et al. (arXiv 2404.13076), Netflix spec v1.5, EBU R128,
  Spotify for Artists, Ian Shepherd, WCAG 1.4.7.
* `gkjohnson/three-gpu-pathtracer` v0.0.28 (SSS, area lights, DOF, denoiser, progressive accumulation;
  WebGPU line + older WebGL2 path tracer).
* `mrdoob/three.js` — `webgpu_postprocessing_anamorphic` (high-pass → horizontal blur → tint).
* `pmndrs/postprocessing` — `EffectPass`, `HalfFloatType`, `ToneMappingEffect`.
* Our own measured figures: V3.1 master (0.00 % clip, min luma 11.85, LRA 6.0 LU, −14.6 LUFS,
  −2.6 dBTP, 13 whooshes, 12 cuts / 30 s, longest shot 3.33 s, type tracking 0.27 em).
