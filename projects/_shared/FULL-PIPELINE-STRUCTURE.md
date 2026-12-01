# The full structure — idea → research → story → script → thumbnail → metadata → publish

Monarch Cam / Extinct Life / Monarch Edits · owner-approved pipeline
Version: 1.1 · 30 Nov 2026 · supersedes ad-hoc stage handling in earlier project folders.

**v1.1:** measurement layer added (S4/S3 now have running instruments), live status rebuilt, metadata path corrected to `04-metadata/`.

This is the machine. Every video walks the same seven stages, in order, with one gate per stage.
Nothing moves forward until its gate passes. Every stage leaves one artifact in the Drive folder.

---

## 0. The map

| Stage | What it produces | Gate to pass | Owner of the decision |
|---|---|---|---|
| S0 Idea | candidate list + scorecard | SI percentile + coverage audit + differentiation | you approve topic |
| S1 Research | `research.json`, `claims.json` | 100% claims sourced, gap verified | me |
| S2 Story | `story.json` (beats, timings) | beat count, word budget, WPM | me |
| S3 Script | `script-locked.md` | retention architecture + cues complete | you approve script |
| S4 Thumbnail | `-FINAL-UPLOAD.jpg` + `thumb-brief.md` | curiosity gate + 168 px + truth gate | you pick concept |
| S5 Metadata | `metadata.md` | title/description/tags/disclosure checklist | me |
| S6 Production | renders, VO, master | 3D feasibility + LUFS + no-fake-footage | video agent |
| S7 Publish & learn | live video + 48 h log | measurement + one-variable iteration | me, reported to you |

Four things are yours only: **approve topic, approve script, pick thumbnail, hand to video agent.**
Everything else is mine.

---

## S0 — Idea

**Input:** a claim that looks impossible on its face.
**Output:** `01 - Research & Claims/idea-scorecard.json`

### Where ideas come from
1. Niche scans (YouTube Data API, `tools/research-agent/outlier_scan.py`) — percentile SI, not raw multiples.
2. Primary literature with a counter-intuitive number.
3. A mechanism everyone states wrongly (the strongest source: "snakes dislocate their jaws").

### Scorecard (100 points, pass ≥ 80)

| Criterion | Max | Question it answers |
|---|---|---|
| promiseClarity | 18 | can the promise be said in one line? |
| visibleProof | 19 | can 3D actually show the evidence? |
| novelty | 11 | is the gap real, or is everyone covering it? |
| evidence | 13 | are there primary sources, not blog echoes? |
| emotionalStakes | 8 | does it cost something, or save something? |
| formatFit | 7 | Short or long, and does it need the length? |
| rights | 5 | are we clear to illustrate it? |
| feasibility | 4 | can it be built in the studio's toolchain? |

### Hard gates
- **Coverage audit:** list the existing coverage, its scale, its age. If the top result is < 12 months old and > 2M views, the gap is probably closed.
- **Differentiation file:** one paragraph saying what nobody else says.
- **Saturation kill:** if the same claim is the top result on 3+ channels, kill it.
- **SI rule:** use percentile SI against the 200-claim cohort; never pick on raw outlier multiple alone. `R = pct(D) / pct(SI)`.

---

## S1 — Research

**Output:** `research.json` (sources + findings + gaps), `claims.json` (ledger)

### Source discipline
- Primary paper first (DOI, sample size, what was measured vs inferred).
- Secondary only to explain, never to establish.
- Textbook anatomy is labelled **textbook**, never "a study found".
- Every factual line gets a ledger entry with `category`: published-finding / textbook / inference / hypothesis / illustration / unknown.

### Claim categories that are mandatory
`published-finding` · `textbook` · `modelled-reconstruction` · `illustrative-animation` · `hypothesis` · `unknown-limitation`

### Gate
- 100% of narration lines map to a claim.
- Anything unverified is either cut or stated as unknown in-video.
- Validator: `node tools/extinct-studio/claims-rights.js` → `ok: true`.
- Two open unknowns are acceptable *if named on screen or in description*.

---

## S2 — Story

**Output:** `story.json` (beats, seconds, word counts)

### Long-form (16:9) — 7 beats
1. Cold open — the impossible frame (0–11 s)
2. Promise + first open loop
3. Mechanism part 1 (myth destruction)
4. Measurement / evidence
5. Mechanism part 2 (the invisible half)
6. **Twist** — the correction to what the viewer just believed
7. Stakes + reprise + loop back to frame 0

Authoring rate: **145 WPM**. Target 4:00–5:00. A 40 s sourced segment is the honest path to 5:00; padding is the failure mode.

### Short-form (9:16) — 5 beats
Hook (0–1 s) → promise → one mechanism → twist → loop to frame 0.
30–45 s · 70–85 words · max 12 words/sentence · 5-hook bake-off before locking.

### Gate
- Long: 8.5–11.5 avg words/sentence, max 20.
- Short: ASL ≤ 1.5 s in the first 10 s, first cut < 1 s, CPM ≥ 30.
- Long is never a crop of a Short; the Short spin-off is its own script.

---

## S3 — Script

**Output:** `02 - Script/script-locked.md`

### Required anatomy
- Narration in plain sentences, one idea per line.
- `[3D_CUE]` at the top of every visual change, with a timecode.
- `[SFX_CUE]` at every sound event.
- `[TWIST_BEAT]` marking the correction, with the exact line.
- TTS pronunciation notes for names and numbers.
- A handoff block: runtime, word count, palette, frame rate, loudness.

### Retention architecture (long)
- Two open loops planted before 1:30, both paid.
- Pattern interrupt every 18–25 s (cut, colour inversion, label pop, silence drop).
- Twist at 55–65% of runtime.
- Ending returns to frame 0 and asks for a rewatch.

### Gate
- Every promise in the script is paid on screen.
- No stage-1/2 audio, TTS, or renders.
- Owner approval recorded.

---

## S4 — Thumbnail

**Output:** `05 - Thumbnail & Packaging/thumb-*-FINAL-UPLOAD.jpg` + `thumb-brief.md`
Full detail: `projects/_shared/thumbnail-plan-2026-11-25.md`

### The rule the channel learned the hard way
A finished image asks no question. The thumbnail must be an **unfinished sentence**; the video is the last word. Never print the answer (age, cause, number that resolves it) on the image.

### Mechanic library
Occlusion · Unidentifiable subject · Pointer at a genuinely ambiguous detail · Text/image contradiction · Scale violation · Frozen mid-action · Structure where skin should be.

### Gates
- **G1 Question gate:** one question, ≤ 12 words, written before rendering.
- **G2 Blind gate:** a person shown it for 3 s asks a question in the same family.
- **G3 168×94 gate:** the anomaly survives the downscale.
- **G4 Truth gate:** the ledger pays the promise; no overreach.
- **G5 Safety gate:** no gore, no decay bait, no fake found-footage.
- **G6 Originality gate:** not a copy of the niche's top thumbnail.

### Rubric
7 criteria × 0–5 = 35: question sharpness, legibility, anomaly, unresolved-ness, truth, safety, differentiation. **Pass ≥ 28.** Any 0–1 on unresolved-ness, truth or safety kills the concept.

### Technical spec

| Item | Value |
|---|---|
| Canvas | 1080 × 1920 (Shorts) / 1920 × 1080 (long) |
| Safe zone | bottom 230 px, top 120 px, right 170 px free of text |
| Main line | ≥ 130 px cap height, bold, 4–6 px black outline |
| Accent | one colour only, series cyan `#46e8ff` |
| Export | JPG q95 **under 2 MB** (YouTube hard limit) + PNG master |
| Measured targets | luma 40–90 · contrast ≥ 130 (aim 145) · focal concentration ≥ 0.85 · text load ≤ 8% |
| Measured by | `python3 tools/research-agent/thumb_score.py <file>` — exit-coded, run before upload |

### Tests before upload
168×94 downscale · 40 px squint · side-by-side with 3 competitors · text/background contrast ≥ 4.5:1 equivalent.

---

## S5 — Metadata

**Output:** `04-metadata/metadata.md` (mirrored into Drive `05 - Thumbnail & Packaging`)

### Title
- Shorts: **≤ 45 characters**, concrete object + hard number, no colon-clickbait.
- Long: ≤ 60 characters, promise stated, no "you won't believe".
- 3 ranked options with character counts, one picked.

### Description skeleton
1. One-line promise, then the open loop.
2. 5–6 bullets, each a verifiable fact from the ledger.
3. Sources: DOI or primary link, dated.
4. Credit/attribution line where the subject has a community or a discoverer.
5. Illustration note: "all 3D is original, reconstructions are modelled".
6. AI disclosure line.
7. Three hashtags, never in the title.

### Tags
12 tags: 4 broad, 4 niche, 4 long-tail phrasing.

### Pinned comment
One new fact (not in the video) + one question that invites a reply with an opinion, not a yes/no.

### Checklist
- [ ] Category and language set
- [ ] AI disclosure on
- [ ] Captions uploaded (English US)
- [ ] Thumbnail = the `-FINAL-UPLOAD.jpg`, under 2 MB
- [ ] Source links open without a login
- [ ] No claim in the description that is not in the ledger

---

## S6 — Production (video agent)

**Output:** renders in `03 - Voice-over` and `04 - Proof & Videos`

| Item | Long | Short |
|---|---|---|
| Frame | 1920×1080, 30 fps | 1080×1920, 30 fps |
| Loudness | −19 LUFS, −1.5 dBTP | −19 LUFS, −1.5 dBTP |
| Palette | series palette only, cyan accent | same |
| 3D | original only, V6.2 IMAX language | same |
| Proof | every claim has a visible frame | same |

Rules: no gore, no pest-filth, no illustrative 3D presented as real footage, no spoken like/subscribe CTA.

---

## S7 — Publish & learn

- 48 h: read CTR + retention; change **one** variable per 48 h (text verb → occlusion amount → accent → crop).
- Log the change with measured metrics in the project folder.
- Every video adds to the cohort that the SI percentile is computed against.

---

## Appendix A — File naming

```
projects/<slug>/
  stage-1-research/   research.json · idea-scorecard.json · brief-for-script-agent.md
  stage-2-script/     story.json · claims.json · script-locked.md
  stage-2-packaging/  thumb-*-MASTER-*.png · thumb-*-FINAL-UPLOAD.jpg · thumb-brief.md · mobile-test-168x94.png
  04-metadata/        metadata.md
```
Drive mirrors it as five numbered stations: `01 - Research & Claims` · `02 - Script` · `03 - Voice-over` · `04 - Proof & Videos` · `05 - Thumbnail & Packaging`.

## Appendix B — Definition of done (per video)

- [ ] Scorecard ≥ 80, coverage audit attached
- [ ] research.json + claims.json validated
- [ ] story.json within word/WPM budget
- [ ] script-locked with cues and twist placed
- [ ] thumbnail passes G1–G6 and the 168 px test
- [ ] metadata complete with disclosure
- [ ] all files in the right Drive station
- [ ] owner approved topic, script, thumbnail

## Appendix C — Live status (30 Nov 2026)

| Video | S0 | S1 | S2 | S3 | S4 Thumbnail | S5 Metadata | S6 | Blocked on |
|---|---|---|---|---|---|---|---|---|
| **Zhùr wolf pup** (Extinct Life, Short) | ✅ 88 | ✅ | ✅ 33 s | ✅ | ✅ **v4 delivered, PASS 6/6** | ✅ v2 | ⏳ video agent | nothing — ready to hand over |
| **The Egg Clock** (Monarch Cam, Short) | ✅ 84 | ✅ | ✅ 33 s | ✅ | ✅ **v3 delivered, PASS 6/6** | ✅ v2 | ⏳ video agent | nothing — ready to hand over |
| **Snake gape** (Monarch Cam, long) | ✅ 85 | ✅ | ✅ 4:00 | ⚠️ locked v2 **fails its own audit** | ✅ locked A2 (contrast 120 — weak) | ❌ not written | ⏳ | fix 32-word sentence + rebuild A2 contrast + write metadata + your script approval |

### What the gate layer already caught

| Asset | Defect | Status |
|---|---|---|
| `script-locked-v2-engagement.md` (snake) | 32-word sentence vs 22-word cap; 14 s cue gap | **open** — hard fail |
| `thumb-A2-python-snorkel.png` (snake) | contrast 120 vs gate 130, below cohort median 146 | **open** |
| wolf v4 / egg v3 thumbnails | raw renders failed contrast (127 / 122), egg luma 36.5 | **fixed** — 146 / 156 |
| 16:9 crop of a 9:16 design | all copy lost in search/related surfaces | **fixed** — dedicated 16:9 companions |

---

## Appendix D — The measurement + automation layer

This is what turns the pipeline from a checklist into a system that can catch itself.

| Layer | File | What it does | When it runs |
|---|---|---|---|
| Thumbnail pre-flight | `tools/research-agent/thumb_score.py` | luma, contrast, saturation, saliency centroid, focal compactness, text load, 168 px survival, distinctness vs cohort | before every upload |
| Script pacing audit | `tools/research-agent/script_audit.py` | WPM, ASL, sentence cap, cue density and worst gap, hook speed, twist position, banned tropes; exit 1 on hard fail | at S3 lock and nightly |
| Cohort refresh | `tools/research-agent/outlier_scan.py` + workflow | official Data API pull, percentile SI against the cohort | manual + nightly |
| Nightly audit | `.github/workflows/nightly-audit.yml` | re-scores every locked thumbnail, re-audits every locked script, commits trail to `research/audits/` | 03:17 UTC daily |

**Design rule:** a gate that cannot fail a build is not a gate. The nightly run commits its report *and then* fails when a locked asset stops passing — which is exactly what happened on 30 Nov (script audit exit 1 on the 32-word sentence).

**Autonomy ladder:** L1 scripted measurement ✅ · L2 scheduled self-audit ✅ · L3 self-proposing concepts (next) · L4 self-correcting rubric weights (**blocked** — needs YouTube Analytics OAuth for real CTR/retention; without it any "self-improving" claim is theatre).
