# Tabhai upgrade — what the best in the world actually use, and what we now run

Date: 25 Nov 2026 · Scope: every stage S0 → S7 of `FULL-PIPELINE-STRUCTURE.md`
Method: GitHub API inventory (stars, licence, last push verified on 29 Nov 2026), web research, and two new instruments built into the repo this pass.

**Verification note:** repo numbers below are live API reads, not memory. Web numbers are graded A/B/C for reliability, because most thumbnail "studies" are marketing blogs citing each other.

---

## 1. Verified open-source inventory (GitHub API, 29 Nov 2026)

| Repo | Stars | Licence | Last push | What it gives us | Stage |
|---|---:|---|---|---|---|
| `yt-dlp/yt-dlp` | 211,507 | Unlicense | 2026-11-24 | reference-quality metadata parsing, format inventory | S0 |
| `openai/whisper` | 113,709 | MIT | 2026-08-31 | word-level transcription for captions | S6 |
| `SYSTRAN/faster-whisper` | 27,103 | MIT | 2026-11-25 | 4× faster CTranslate2 Whisper, runs in CI | S6 |
| `WyattBlue/auto-editor` | 6,211 | Unlicense | 2026-11-28 | silence/motion trim, pacing to a target runtime | S6 |
| `ManimCommunity/manim` | 43,088 | MIT | 2026-11-27 | precise 2D data overlays (charts, arrows, callouts) | S6 |
| `hexgrad/kokoro` | 10,452 | Apache-2.0 | 2025-08-06 | 82M-param TTS, CPU-fast, natural | S6 |
| `SWivid/F5-TTS` | 15,682 | MIT | 2026-11-26 | flow-matching TTS, voice cloning | S6 |
| `resemble-ai/chatterbox` | 28,191 | MIT | 2026-11-04 | SoTA open TTS, emotion control | S6 |
| `Comfy-Org/ComfyUI` | 149,141 | GPL-3.0 | 2026-11-29 | node graph for image/video passes | S6 |
| `Wan-Video/Wan2.2` | 19,004 | Apache-2.0 | 2026-09-21 | open video generation | S6 (restricted) |
| `Lightricks/LTX-Video` | 11,531 | Apache-2.0 | 2026-11-02 | fast video generation | S6 (restricted) |
| `openai/CLIP` / `mlfoundations/open_clip` | 34,676 / 14,296 | MIT / — | 2026-03-25 / 2026-11-28 | image↔text alignment: does the thumb match the title | S4 |
| `crewAIInc/crewAI` | 61,352 | MIT | 2026-11-29 | role-playing agent orchestration | S7 |
| `microsoft/autogen` | 61,965 | CC-BY-4.0 | 2026-11-12 | agent conversations | S7 |
| `BerriAI/litellm` | 64,107 | — | 2026-11-29 | one gateway for 100+ model APIs | S7 |
| `yanhua1010/self-media-content-workflow` | 750 | MIT | 2026-11-09 | agent "skills" for briefs, trend research, packaging | S0/S5 |
| `SamurAIGPT/AI-Faceless-Video-Generator` | 553 | MIT | 2026-09-17 | end-to-end faceless pipeline reference | S6 |
| `IgorShadurin/app.yumcut.com` | 916 | — | 2026-11-21 | prompt→vertical video, modern stack reference | S6 |
| `SaarD00/AI-Youtube-Shorts-Generator` | 285 | MIT | 2026-10-13 | faceless factory pattern | S6 |
| `Dark2C/Viral-Faceless-Shorts-Generator` | 130 | — | 2026-05-10 | trending-topic → script → TTS chain | S0/S6 |

### Verdict on the "faceless automation" repos

All four faceless generators are the same design: trending topic → LLM script → TTS → stock clips → captions. They optimise **volume**, and volume is exactly what YouTube's inauthentic-content enforcement now demotes. They are useful as a wiring reference (ffmpeg graph, caption burn-in), and worthless as a model for Monarch, which sells original 3D and verified claims.

**Adopt:** their ffmpeg/caption plumbing, nothing else.

---

## 2. Web research, graded

| Finding | Source grade | Do we adopt? |
|---|---|---|
| Thumbnails with 0–2 words average 6.8% CTR, 3–5 words 5.9%, 6+ words 4.3% | C (blog, cites TubeBuddy/vidIQ) | **Yes** — cap text at 3 words, our current 4-word rule is too loose |
| High-contrast thumbnails see up to 154% higher CTR than low contrast | C | **Yes**, but we already measure contrast; keep the ≥130 gate |
| "Faces boost CTR 38%" vs "300k-video dataset found faces perform the same as no faces" | C, contradicting | **No** — the contradiction is the finding. Our faceless 3D lane is not penalised by the evidence |
| One dominant subject should occupy 40–60% of the frame | C | **Partly** — our measured winners sit at 5–15% highlight mass with a large lit body; keep our own measurement over this claim |
| Shorts need 70%+ retention; swipe-away decided in the first 2–3 s; loop rate >100% is a strong secondary signal | C (aggregated creator analytics) | **Yes** — matches our 1.5 s first-cut rule and loop-to-frame-0 ending |
| YouTube's official **Test & Compare** picks the winner on **watch time**, not CTR | B (platform behaviour) | **Yes** — this is our real A/B loop, and it changes what we optimise for |
| Red beats blue by 23% | C | No — colour psychology claims of this type do not survive contact with our own cohort; we measure our niche instead |

Not done this pass, stated plainly: Reddit/Instagram/TikTok scraping. Those hosts are not reachable from this sandbox, and inventing what creators say there would poison the data.

---

## 3. Built this pass (code, not slides)

### `tools/research-agent/thumb_score.py`
Turns the thumbnail rubric into measurement: luma, contrast, saturation, saliency centroid, focal compactness, text load, structure survival at 168 px, and distinctness against the competitor cohort centroid.

First run immediately caught a real defect in an asset we had already locked:

| Thumbnail | Contrast | Gate (≥130) | Cohort median (146) |
|---|---:|---|---:|
| `thumb-A2-python-snorkel.png` (locked) | **120** | FAIL | below median |
| wolf v3 | 181 | pass | above |
| egg v2 | 177 | pass | above |

The long-form thumbnail was the weakest asset in the building and nobody had noticed.

### `tools/research-agent/script_audit.py`
Pacing enforcement: WPM band, sentence length, cue density, worst cue gap, hook speed, twist position, banned tropes.

First run on the locked long script:

```
240s · 595 words · 148.8 wpm · ASL 9.8 · twist at 135s (56.2%) · cues every 9.2s
FAIL longest_sentence_ok   (32 words, rule is 22)
advisory: worst cue gap 14.0s
```

My own "locked" retention script violates the channel's own rule. That is the audit doing its job on the author, which is the point of building it.

### `.github/workflows/nightly-audit.yml`
Autonomy layer: daily at 03:17 UTC it refreshes the competitor cohort through the official API, re-scores every locked thumbnail, re-audits every locked script, and commits the trail to `research/audits/`. It never edits a deliverable and it fails the run when a locked asset stops passing its own gate.

Why this architecture: the agent sandbox cannot reach `i.ytimg.com` or the Actions blob CDN, so measurement happens on the runner and travels back as committed JSON. The repo is the memory; Actions is the muscle; no credential ever passes through chat.

---

## 4. Twelve upgrades, ranked by impact ÷ effort

| # | Upgrade | Stage | Effort | Why it wins |
|---|---|---|---|---|
| 1 | Pre-flight scorer on every thumbnail ✅ built | S4 | done | kills dead assets before upload |
| 2 | Script pacing audit ✅ built | S3 | done | enforces retention rules objectively |
| 3 | Nightly cohort + audit trail ✅ built | S0/S7 | done | the cohort compounds; the channel learns |
| 4 | **Text cap 3 words**, main line ≥ 130 px | S4 | 10 min | the only web finding that is both consistent and actionable |
| 5 | Fix the 32-word sentence in the long script | S3 | 15 min | fails our own hard gate |
| 6 | Re-cut the locked A2 thumbnail for contrast 120 → ≥140 | S4 | 30 min | weakest asset in the building |
| 7 | `faster-whisper` word timings for captions and ASL verification | S6 | 2 h | verifies the delivered VO, not the intended script |
| 8 | `auto-editor` pass to hit a runtime target without padding | S6 | 2 h | solves the 4:20 vs 5:00 problem honestly |
| 9 | TTS bake-off: kokoro vs F5 vs chatterbox on the same 40 s | S6 | 3 h | own voice, own rights, zero per-video cost |
| 10 | Manim overlays for the two data beats (gape scaling, relative prey mass) | S6 | 1 day | precise, on-brand, no stock |
| 11 | CLIP thumb↔title alignment score inside the nightly run | S4 | 1 day | catches "thumbnail doesn't match promise" mechanically |
| 12 | **YouTube OAuth Analytics**: real CTR + retention curves | S7 | needs you | the only ground truth we cannot measure from outside |

### Rejected, with reasons

- **crewAI / autogen orchestration** — we already have a deterministic pipeline in the repo plus Actions. Agents add nondeterminism and cost to a job that is currently reproducible. Revisit only when a stage genuinely needs branching search.
- **Wan 2.2 / LTX-Video for hero visuals** — violates "original 3D only" and risks presenting generated footage as the real thing. Allowed only for texture plates with disclosure, which is not worth the review overhead.
- **Face-based CTR chasing** — the evidence contradicts itself and the channel's lane is faceless 3D.
- **Mass-produced faceless factories** — the exact pattern the platform now demotes.

---

## 5. Autonomy ladder (where we actually are)

| Level | Meaning | Status |
|---|---|---|
| L0 | manual everything | passed |
| L1 | scripted measurement | **now** — pre-flight, pacing, cohort |
| L2 | scheduled self-audit with committed trail | **now** — nightly workflow |
| L3 | self-proposing: system drafts the next 3 concepts + scores them unattended | next: needs S0 automation |
| L4 | self-correcting: performance data feeds back into the rubric weights | blocked on OAuth analytics (item 12) |

We are at L2 with a clear L3 path. L4 cannot be faked: without real CTR and retention curves, any "self-improving" claim is theatre.

---

## 6. Next three builds, in order

1. **Gate hardening** (30 min): text cap 3 words in the plan, split the 32-word sentence, re-grade A2 contrast above 140.
2. **Concept generator** (half day): S0 automation that takes a keyword set, pulls the cohort, extracts the promising gaps, writes 5 concepts, and scores them with the existing rubric — output is a ranked list, not a script.
3. **Voice + timeline** (one day): TTS bake-off, `faster-whisper` timings, `auto-editor` trim to target, loudness to −19 LUFS / −1.5 dBTP.

---

## 7. Sources

- GitHub API repository metadata, read 29 Nov 2026 (all rows in §1).
- `github.com/<repo>` for each item above.
- Web: `yt-thumbnail-downloader.org/blog/analyzed-10000-youtube-thumbnails`, `tubeanalytics.net/blog/youtube-ctr-optimization`, `brandmag.net/youtube-thumbnail-trends-2025-what-gets-clicks`, `thumbnailcreator.com/blog/case-study-high-ctr-thumbnails-balanced-design`, `note.com/aumentayoutube/n/nec667947a858`, `virvid.ai/blog/how-to-get-views-youtube-shorts-2026-algorithm-secrets`, `vexub.com/blog/youtube-shorts-algorithm`, `directai.app/blog/youtube-shorts-algorithm`, `clipspeed.ai/blog/youtube-shorts-algorithm-decoded.html`, `influenceflow.io/resources/youtube-shorts-and-long-form-video-strategy-the-complete-2026-creators-guide-1/`.
