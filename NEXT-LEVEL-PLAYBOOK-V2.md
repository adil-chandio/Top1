# NEXT-LEVEL STUDIO PLAYBOOK — V2

Owner: Adil · Channels: Monarch Cam (`monarch-cam`), Extinct Life (`extinct-channel`)
Supersedes: `NEXT-LEVEL-PLAYBOOK.md` (V1, process-only)
Rule: nothing is pushed to GitHub. Workspace + Google Drive only. Engine: `tools/monarch-v6-imax-sdk/`.

---

## 0. What V2 adds over V1

V1 was a process. V2 is a **measurement system with tools attached**. Six upgrades:

| # | V1 | V2 |
|---|---|---|
| 1 | Coverage audit by hand | Saturation Index, computed from official API, with a numeric kill line |
| 2 | Idea scoring by feel | Demand-to-Saturation ratio (R), logged in an Idea Bank |
| 3 | Thumbnail scored 0–5 subjectively | 12-point binary checklist + CLIP/LightGBM scorer + forced-choice vs 5 niche winners |
| 4 | Script judged on vibes | Promise-chain integrity test + retention architecture with fixed twist position |
| 5 | No cost model | Production hours estimator, ideas killed for cost before scripting |
| 6 | No learning loop | 72 h post-mortem feeding a measured swipe file that every future decision uses |

One line: **V1 told us what to do. V2 tells us what is true.**

---

## 1. System map — six engines

```
[1] RADAR      find what is moving            → weekly, automated
[2] AUDIT      prove demand AND scarcity      → per candidate, numeric
[3] PACKAGING  thumbnail + title first        → per project, scored
[4] SCRIPT     written to pay off packaging   → per project, gated
[5] PRODUCTION 3D cost + rights + claims      → per project, estimated and logged
[6] LEARNING   CTR, retention, post-mortem    → per publish, compounding
```

Every engine has an input, a numeric output, and a kill rule. If an engine cannot produce its number, the project stops there.

---

## 2. Toolchain — what actually exists, and what we take from it

Researched from GitHub and public sources. Licenses noted because we may vendor code into this repo.

### 2.1 Research and outlier detection

| Repo | License | What it does | How we use it |
|---|---|---|---|
| `mrabr381/open-vidiq` | MIT | Outlier vs channel median, velocity, keyword lift, title generation from YouTube Data API | Pattern source for velocity + keyword-lift maths; we already have our own scanner, so we borrow the **velocity** metric |
| `NesDevr/youtube-content-analyzer` | — | Workspace-based research with `recent-median-v1` outlier metric, format separation (Shorts ≤180 s), confidence + sample size, "insufficient data" state instead of fake scores | **Adopt the metric definition.** Our scanner uses lifetime-median; V2 compares recent-median and keeps only rows with ≥5 baseline videos |
| `pandich93/youtube-niche-finder` | — | Self-hosted niche/outlier finder, MCP + HTTP API + worker, Postgres | Reference architecture if we ever want a dashboard |
| `DerickBeckwith/youtube-outlier-scan` | — | Zero-dependency outlier CLI on API v3 | Sanity-check second opinion on the same API |
| `gpsyrou/tube-virality` | MIT | Daily trending + control-group sampling across countries, Parquet storage, virality modelling | Adopt idea of a **control group**: compare our niche candidates against a random baseline, not only against their own channel |
| `AgriciDaniel/youtube-scout`, `adchat/outlierkit-mcp`, `i1s-abhishek/youtube-studio-mcp` | MIT-ish | MCP servers exposing YouTube search/transcripts/comments to agents | Optional: run one locally so I can query the API without burning our workflow quota |

### 2.2 Trend radar

| Repo | License | What it does | How we use it |
|---|---|---|---|
| `scavio-ai/trendscout-radar` | MIT | Cross-platform radar: TikTok, YouTube, Reddit, Google, X, HN → Telegram/Discord/Slack, runs on GitHub Actions | Run weekly on a topic list; **cross-platform spike = idea seed**. Needs a Scavio key — cost is per scan, so we cap it |
| `SocQAPI/open-social-listening` | MIT | Self-hosted social listening, Reddit/TikTok/X/YouTube, spike alerts | Later: comment-theme mining after publish |
| `ishandutta2007/Awesome-Market-Data-Trend-Analysis` | list | Index of trend tools | Reference only |

### 2.3 Thumbnail science

| Repo | License | What it does | How we use it |
|---|---|---|---|
| `Cengineer00/thumbnail-scorer` | MIT | CLIP (ResNet50) embeddings + LightGBM, trained on `log(views / channel average views)` | **This is the missing measurement.** Train once on our niche (2,000 thumbnails), then score every candidate 0–100 against it. Scores are relative, not truth — used as a tie-breaker, never the only gate |
| `shenweichen/DeepCTR` | Apache-2.0 | CTR model zoo | Not needed at our data size; overkill. Logged as "not now" |

**Local rules that beat any model:** one focal subject, 3-second read at 168×94, ≤3 words, ≥40% luminance separation, safe zones clear, and the promise must exist in the first 5 s of the video.

### 2.4 Retention and reverse engineering

| Tool | What it gives | How we use it |
|---|---|---|
| `Dorian25/ytb-most-replayed` | Most-replayed heatmap moments | Reverse-engineer where winners peak; use it to place our twist where their peaks are |
| `jongan69/YouTubeResearchAI` | Video → transcript → literature → cited report | Pattern for our claim ledger: every claim gets a paper or is labelled inference |
| YouTube Studio retention curve (ours) | Real drop-off | Ground truth. Everything else is a proxy |

### 2.5 What we deliberately do not do

- No `yt-dlp` scraping loops, no IP-banned downloaders, no cookie-jar tricks. Our own rule: official API + `fetch_page` metadata only.
- No buying views, no engagement pods, no recycled footage.
- No "guaranteed viral" claims in any deliverable.

---

## 3. Engine 1 — Radar (weekly, automated)

**Goal:** a rolling list of 10 candidate topics per channel, refreshed weekly, so idea selection is never a blank page.

**Inputs:** 5 keywords per channel + 3 trend sources.

**Run:**

```
gh workflow run youtube-outlier-scan.yml --ref <branch> \
  -f keywords="..." -f min_views=5000 -f max_subs=500000 \
  -f min_ratio=2.0 -f format=short|long -f lookback_days=365
```

**Output columns:** video id, title, channel, views, duration, published, outlier multiple, recent-median multiple, keyword that surfaced it.

**Storage:** `/research/radar/<date>-<channel>.csv` + a short `radar-notes.md` (what moved, what died).

**Kill rules at radar stage:** off-spine, foreign-language-only, gore/danger bait, prediction/doomer content, kids content, reposted footage.

---

## 4. Engine 2 — Audit (the gate we got wrong)

### 4.1 Demand

`D = outlier multiple` (recent-median version). Floor: **100x** Shorts, **30x** long.

### 4.2 Saturation Index

Computed per exact claim, from official search plus publisher checks:

```
SI = 2.0 × n_videos_24m            (count on the exact claim, last 24 months)
   + 1.5 × (top_views / 1,000,000) (biggest existing video on that claim)
   + 4.0 × n_major_publishers      (Vox, BBC, Nat Geo, Colossal, PBS, Veritasium, TED)
   + 2.0 × recency_penalty         (1 if a strong video landed < 6 months ago, else 0)
```

Scale: 0 = untouched, 15+ = crowded.

**Kill line: SI ≥ 10.** Between 6 and 10 → allowed only with a **verified factual gap**. Below 6 → proceed.

*Worked example — why kingfisher failed:* n_videos_24m ≈ 20 → 40; top views 15.5M → 23.3; major publishers 4 (Vox, BBC World Service, BBC Ideas, 99% Invisible) → 16; recency 1 → 2. **SI ≈ 81.** That is not "crowded", that is "finished". V1 would have caught this in ten minutes; it wasn't in V1.

### 4.3 Ratio R

```
R = D / max(SI, 1)
```

- R ≥ 20 and SI < 6 → **strong** (rare, this is what we want)
- R ≥ 10 → **workable** with a real gap
- R < 10 → **park**

### 4.4 Gap verification (no fake gaps)

Open the top 3 existing videos. Fill this table:

| Existing video | Claim they make | What they never show | Is our gap still open? |
|---|---|---|---|

A gap is valid only if it is **a fact they omit and we can prove**. "Ours looks better" is not a gap. If any of the top 3 covers our gap, the gap is dead.

### 4.5 Proof / safety / rights gate

- 100% original 3D buildable, no footage needed.
- ≥ 3 citable findings, ≥ 1 documented surprise.
- No gore, distress bait, medical/financial claims, danger porn, doomer predictions.
- Rights: original geometry, cited sources, license recorded per asset.

### 4.6 Audit output

`01-research/audit.md` with D, SI, R, the gap sentence, the 3-video check table, and the kill/pass verdict. Plus `research.json` (schema-validated).

---

## 5. Engine 3 — Packaging Lab (thumbnail + title first)

### 5.1 The promise chain (written before any drawing)

```
THUMBNAIL promises:  "____________"
FIRST 2.5 s shows:   "____________"
PAYOFF lands at:     "__ s" with "____________"
PROOF on screen:     "____________"
```

If those four lines do not line up, the project stops here. This single test would have caught every script/thumbnail mismatch we have had.

### 5.2 Thumbnail protocol

1. Generate **3 concepts** with `generate_image`: macro-detail, scale-contrast, split-frame.
2. Binary checklist, 12 items, all must be yes:
   - one focal subject · subject 45–65% of frame · 3-second read at 168×94 · ≤3 words · ≥40% luminance separation · palette-only colors · accent on the single most important pixel · bottom 20% clear · right 15% clear · promise visible in first 5 s · no fake imagery · no competitor framing copied.
3. **Forced choice:** place our 3 concepts beside 5 measured niche winners at mobile size. Pick by eye, blind to which is ours.
4. **Model tie-break:** score with `thumbnail-scorer` (once trained). Use only when the forced choice is close.
5. Log everything in `02-thumbnail/thumbnail-brief.md`.

**Lock rule:** pass all 12 items AND win or tie the forced choice.

### 5.3 Title protocol

- Shorts ≤ 45 chars, long ≤ 60.
- One concrete noun, one number, one unresolved word.
- 5 options, ranked, with char counts.
- The title must not repeat the thumbnail's words — thumbnail shows, title adds.

---

## 6. Engine 4 — Script engine

### 6.1 Specs

**Short:** 25–35 s, 70–85 words, ≤12 words/sentence, `[3D_CUE]` every 2–3 s, one `[TWIST_BEAT]`, `[SFX_CUE]` per beat, loop line = frame 0, −16 LUFS.
**Long:** ~5:00, ~720 words, seven required beats, −19 LUFS, never cropped to a Short.

### 6.2 Retention architecture

```
0–3 s    pay the thumbnail promise visually, no logo, no intro
3–8 s    plant the open loop (question the viewer must resolve)
8–40%    proof stack: evidence, numbers, mechanism
40–60%   TWIST (the correction or the impossible detail)
60–85%   consequence: what the twist changes, the real limit
85–100%  restate the loop, land the same image as frame 0
```

Twist position is fixed in the 40–60% band because that is where measured winner heatmaps peak.

### 6.3 Hook bake-off

Five formulas, scored on sync / curiosity gap / clarity: Negative-Danger, Impossible Scale, Counter-Intuitive, Hidden Mechanism, Direct Challenge. Pick #1. Runner-up becomes the twist, not a second hook.

### 6.4 Claims discipline

Every factual line classified: `published-finding`, `measured`, `derived-calculation`, `modelled-reconstruction`, `illustrative-animation`, `hypothesis`, `unknown-limitation`. Validated by `validateClaims()`. Modelled frames get labels. No inference sold as observation.

### 6.5 Read-aloud gate

Timer + word count must land inside 25–35 s at 140–150 WPM. Over → cut words, never rush.

---

## 7. Engine 5 — Production reality

### 7.1 Cost estimator

| Asset class | Hours |
|---|---|
| Hero macro object | 2 |
| Cutaway / loft with internal structure | 4 |
| Physics sim (particles, pressure, crystal growth) | 5 |
| Character/creature rig | 6 |
| Data visualisation | 1.5 |
| Loop reset frame | 1 |

`cost = Σ assets`. Budget per Short: **≤ 20 h**. Per long: **≤ 60 h**. Over budget → simplify the beat, not the deadline.

### 7.2 Rights registry

`rights.json` per project: fonts, music, voice, textures, HDRIs, reference images — each with license and proof. Unresolved = no publish.

### 7.3 Handoff package (Drive)

```
<channel>/<project-slug>/
  00-brief/brief.md
  01-research/research.json · audit.md · sources.md
  02-thumbnail/thumbnail-locked.png · thumb-v1a/b/c.png · mobile-test.png · title-options.md
  03-script/script-locked.md · story.json · claims.json · vo-script.txt · stage3-handoff.md
  04-metadata/metadata.md
  05-refs/
```

`vo-script.txt` = plain narration, one sentence per line, no cues. `stage3-handoff.md` = timings, assets, palette, audio spec, labels, attribution, loop requirement.

---

## 8. Engine 6 — Distribution and learning

### 8.1 Publish sequence (first 24 h)

1. T−15 min: upload unlisted, captions, category Science & Technology, language English (US).
2. T+0: publish, pin comment (one new fact + one question + one link).
3. T+20 min: publish the paired Short, set Related video to the long.
4. T+2 h: community post — a 4-option quiz tied to the video.
5. T+24 h: reply to every comment with a question, not a thank-you.

### 8.2 Metrics to record at 72 h

| Metric | Why |
|---|---|
| Impressions, CTR | Was the packaging right? |
| Average view duration + curve | Where did it break? |
| Views per swipe (Shorts) | Did it survive the first second? |
| Like/comment ratio | Did it land emotionally? |
| Traffic source split | Search vs browse vs suggested |

### 8.3 Diagnosis rules

- Drop in first 2 s → thumbnail/hook mismatch, not the script.
- Drop at 40–60% → twist arrived without a set-up.
- Drop at 95% → loop broken.
- High impressions, low CTR → thumbnail or title.
- Low impressions → topic too narrow or account too cold; fix distribution, not the video.

### 8.4 Compounding artifacts

- `SWIPE-FILE.csv` — every niche winner we measured: thumbnail path, title, views, duration, date, channel size, notes.
- `IDEA-BANK.md` — every idea: id, channel, spine fit, D, SI, R, verdict, revisit date.
- `POSTMORTEMS.md` — one page per publish, what we changed as a result.

Without these three files, every project restarts from zero. With them, project 20 is cheaper and smarter than project 1.

---

## 9. Idea Bank schema

```yaml
id: MC-014
channel: monarch-cam
title_seed: "The bird that solved a train problem"
claim: "Kingfisher beak geometry matched the optimised Shinkansen nose"
D: 433.5          # demand multiple
SI: 81            # saturation index
R: 5.3            # D / SI
gap: "none verified - top 3 videos cover the correction"
cost_hours: 38
verdict: killed
reason: "coverage audit: Vox + BBC + 99% PI on the same claim"
revisit: 2027-06
```

Killed ideas stay in the bank with their numbers. Re-litigating without new data is banned.

---

## 10. Risk register

| Risk | Impact | Control |
|---|---|---|
| Choosing a saturated topic | Wasted production | SI gate, mandatory, numeric |
| Fake gap | Bad video | Open top 3 videos, table must be filled |
| Thumbnail/promise mismatch | Retention collapse | Promise-chain test before drawing |
| Claim inflation | Trust + policy | Claims ledger, validation script |
| Rights surprise | Strike/demonetisation | `rights.json`, no unresolved asset |
| AI disclosure gaps | Policy | Disclosure line in every description |
| Copying competitor framing | Originality strike | 3 concepts from our palette only, no reference tracing |
| Long-form demand assumed | Empty features | Long needs its own D and SI or an explicit risk note |
| Sandbox limits | Blind spots | If thumbnails can't be downloaded, say "unaudited" — never imply a visual audit happened |

---

## 11. Cadence and rollout

**Weekly rhythm**

- Mon: Radar refresh (both channels)
- Tue: Audit 6–8 candidates → Idea Bank
- Wed: Packaging Lab on the top idea
- Thu: Script + claims
- Fri: Drive handoff + metadata
- Sun: Post-mortem of anything published

**30 / 60 / 90 days**

- **Day 30:** scanner upgraded to recent-median; SI implemented in the workflow; 30 winners in the swipe file; Idea Bank live with numbers.
- **Day 60:** thumbnail scorer trained on 2,000 niche thumbnails; forced-choice protocol running; first 6 publishes with post-mortems.
- **Day 90:** R-based selection proven or disproven on our own data; series arcs defined; Short↔long funnel producing measurable cross-traffic.

---

## 12. Definition of done (per stage)

| Stage | Done means |
|---|---|
| Radar | CSV + notes committed locally, 10 candidates per channel |
| Audit | D, SI, R, gap table, verdict, schema-valid research.json |
| Packaging | 3 concepts, 12/12 checklist, forced choice won, title ranked, promise chain written |
| Script | Hook bake-off, word/runtime within spec, cues every 2–3 s, claims validated, read-aloud passed |
| Production | Cost ≤ budget, rights registry complete, handoff folder complete |
| Publish | Metadata, disclosure, safe zones, loop verified, pinned comment ready |
| Learning | 72 h metrics logged, diagnosis written, one rule updated |

---

## 13. What "autonomous ultra" means in practice

Not more words. Four concrete behaviours:

1. **Every claim carries a number or dies.** No adjective survives a gate.
2. **Kill fast, log always.** A killed idea with a reason is progress; a parked idea without one is debt.
3. **One variable per publish.** Thumbnail style, then hook style, never both, so the data teaches something.
4. **The system improves, not just the video.** If a project taught nothing that changes the next project, the project was wasted.

---

## 14. Immediate next actions

1. Add `coverage_audit` to the research workflow: exact-claim search → count, top views, publishers, recency → SI. (Spec in §4.2.)
2. Upgrade scanner to recent-median with sample-size guard, keeping lifetime median as legacy metric.
3. Build `SWIPE-FILE.csv` from the niche winners we already measured (kingfisher excluded, logged as killed).
4. Re-run Monarch Cam long selection under V2 rules and produce 6 candidates with D, SI, R.
5. Start the Idea Bank with the three killed projects and their real numbers.

Nothing above is pushed. Files stay here; final packages go to Drive when you say go.
