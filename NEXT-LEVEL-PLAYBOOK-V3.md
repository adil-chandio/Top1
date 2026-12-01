# NEXT-LEVEL STUDIO PLAYBOOK — V3

Owner: Adil · Channels: Monarch Cam (`monarch-cam`), Extinct Life (`extinct-channel`)
Supersedes: V1 (process) and V2 (measurement)
Rule: no GitHub pushes unless asked. Workspace + Google Drive. Engine: `tools/monarch-v6-imax-sdk/`.

---

## 0. Verdict on V2 — what was still wrong

V2 was a measurement system built on **uncalibrated** numbers. It had gates, but the gates had invented weights and no reference cohort. V3 fixes 14 specific flaws, each with a named source.

| # | V2 flaw | Why it matters | V3 fix |
|---|---|---|---|
| F1 | Saturation Index used invented weights (2.0 / 1.5 / 4.0 / 2.0) | Looks numeric, is arbitrary; two people get different SI for the same claim | SI becomes a **percentile rank** against a fixed 200-claim reference set. No arbitrary weights |
| F2 | `R = D / SI` divided incompatible units | A ratio of a multiple and a score means nothing | R becomes **percentile(D) ÷ percentile(SI)**, both 0–100 |
| F3 | Scanner used lifetime median views | Old viral videos inflate the baseline, new channels look fake | Recent-median (last 180 days, ≥5 videos) + **velocity** (views per day since publish) |
| F4 | Script spec: 144 WPM | Measured short-form sweet spot is **165–195 WPM** | Raise default to 165–180 WPM, or cut runtime; 33 s must carry ~90–99 words, not 79 |
| F5 | No cut-cadence spec | Winning shorts average **ASL ≈ 1.2 s, first cut < 1 s, ~47 cuts/min**; our cues were every 2–3 s | Add CPM / ASL / time-to-first-cut gates |
| F6 | Thumbnail model treated as truth | `log(views / channel avg)` confounds topic quality with packaging | Score is a **weak tie-breaker only**; trained on same-topic pairs where possible |
| F7 | No audience-demand mining | We guessed what people want instead of reading what they ask | Comment mining engine (`yt-comment-miner`, `consumer_tension`) |
| F8 | Policy risk was one line | YouTube's **inauthentic content** rule (Jul 15 2025, clarified Jul 16 2026) is channel-level and is the real monetization risk | Full Policy Engine with a per-video differentiation file |
| F9 | Predictions had no confidence | A single 100x outlier is not demand; it is one data point | Every score carries sample size + confidence band |
| F10 | No time accounting | We could not say what a project costs in hours | Stage hour log, per project |
| F11 | No post-publish thumbnail test | YouTube has no true A/B for thumbnails | 48 h swap test with measured CTR delta, logged |
| F12 | No series architecture | Recurring formats with distinct episodes are explicitly monetizable | Series bible per channel, 6-episode arcs |
| F13 | Channel knowledge did not transfer | Monarch Cam lessons never reached Extinct Life | Shared `STUDIO-OS` rules + per-channel overrides only where justified |
| F14 | Idea Bank was a table, not a state machine | Nobody knew what was blocked and on whom | Explicit states + owner + blocking reason |

---

## 1. The five engines (V3)

```
[1] DEMAND     what people want, measured            → scans + comment mining
[2] SCARCITY   what is already answered              → calibrated SI percentile
[3] PACKAGING  thumbnail + title + hook + cadence    → scored, benchmarked
[4] TRUTH      claims, rights, policy                → gate, non-negotiable
[5] LEARNING   CTR, retention, swaps, post-mortems   → compounding dataset
```

Rule: **no engine may output a number without a sample size.**

---

## 2. Engine 1 — Demand (scans + comment mining)

### 2.1 Scans (official API only)

Unchanged mechanics: `youtube-outlier-scan.yml` → `outlier_scan.py` → annotations transport.

**V3 metric change:** report three multiples per video.

| Metric | Definition | Use |
|---|---|---|
| `m_life` | views ÷ channel lifetime median | legacy, context only |
| `m_recent` | views ÷ median of last ≤20 uploads in 180 days | primary demand signal |
| `velocity` | views ÷ days since publish | tells us if it is still climbing |

Demand score `D` = percentile of `m_recent` within the scan cohort. 0–100.

Borrowed from: `NesDevr/youtube-content-analyzer` (`recent-median-v1`, insufficient-data state) and `mrabr381/open-vidiq` (velocity).

### 2.2 Comment mining (new)

Purpose: find what the audience **asks for** in words, not what we assume.

Tools:
- `loook/yt-comment-miner` (MIT) — comments + full reply threads → CSV with behavioural signals (questions, "anyone else", fear/pain, gear, timestamp references).
- `soorajramplum-netizen/consumer_tension` (MIT) — comment + transcript pairs, tension extraction.

Protocol:

1. Pick 8–12 top videos in the niche (not only outliers — also mid-performers with high comment rate).
2. Export comments; keep `comments per 1,000 views` as a heat signal.
3. Tag every question into: **confusion**, **desire**, **disbelief**, **request**.
4. A topic enters the Idea Bank only if ≥3 independent comments express the same unmet confusion or disbelief.

Output: `research/comment-signals.md` per channel, refreshed monthly.

### 2.3 Trend radar (optional, key-gated)

`scavio-ai/trendscout-radar` (MIT) — cross-platform spike detection. A topic that spikes on TikTok + Reddit + Google in the same week is an early window. Cost per scan, so run monthly, not daily.

---

## 3. Engine 2 — Scarcity (calibrated)

### 3.1 Reference cohort (build once)

200 claims, sampled across the niches we work in, each measured on four axes:

```
n_videos_24m      count on the exact claim, last 24 months
top_views         biggest existing video on that claim
publishers        count of tier-1 publishers (Vox, BBC, Nat Geo, Colossal, PBS, Veritasium, TED, Kurzgesagt)
recency_months    months since the strongest coverage
```

Store in `research/scarcity-cohort.csv`.

### 3.2 SI as a percentile

```
raw = 0.35·pct(n_videos) + 0.25·pct(top_views) + 0.25·pct(publishers) + 0.15·inv(recency)
SI  = 100 − raw          # higher SI = more saturated
```

Because every term is a percentile against the same cohort, the weights describe **relative importance of the axes**, not magic numbers, and two people measuring the same claim land within a few points.

**Gates**

| SI percentile | Meaning | Action |
|---|---|---|
| < 40 | uncrowded | proceed |
| 40–70 | contested | proceed only with a verified factual gap |
| > 70 | finished | kill |

**Calibration check:** kingfisher must score > 70 in this system. If it does not, the cohort is wrong. That is a test we run before trusting SI.

### 3.3 Ratio R (percentile-safe)

```
R = pct(D) / max(pct(SI), 1)
```

- R ≥ 2.0 → strong
- 1.2–2.0 → workable with gap
- < 1.2 → park

### 3.4 Gap verification (unchanged discipline)

Open the top 3 existing videos. Table: claim they make / what they never show / is our gap still open. If any of the three covers it, the gap is dead. A gap is a **fact they omit**, never a polish difference.

---

## 4. Engine 3 — Packaging

### 4.1 Promise chain (unchanged, still the cheapest test)

```
THUMBNAIL promises:  ______
FIRST 2.5 s shows:   ______
PAYOFF lands at:     __ s with ______
PROOF on screen:     ______
```

### 4.2 Thumbnail — 12 binary checks + forced choice + weak model

Checks: one focal subject · 45–65% frame · 3-second read at 168×94 · ≤3 words · ≥40% luminance separation · palette only · accent on the single most important pixel · bottom 20% clear · right 15% clear · promise visible inside 5 s · no fake imagery · no traced competitor framing.

Then: forced choice against 5 measured niche winners at mobile size, blind. Model score (`Cengineer00/thumbnail-scorer`, MIT) only breaks ties.

### 4.3 Title

≤45 chars (Shorts) / ≤60 (long). One concrete noun + one number + one unresolved word. Five options, ranked, with char counts. Title must not repeat the thumbnail's words.

### 4.4 Hook and cadence gates (new, from measured data)

| Metric | Target | Source |
|---|---|---|
| Words per minute | **165–180** | `TassioSales/shortform-viral-analytics`, 10k shorts, WPM 110–240, sweet spot 165–195 |
| Time to first cut | **< 1.0 s** | `riccivr/retention-analyzer` case data: 0.7 s viral vs 4.2 s baseline |
| Average shot length | **≤ 1.5 s** in the first 10 s, ≤ 2.2 s overall | same: 1.22 s viral vs 4.28 s baseline |
| Cuts per minute | **≥ 30**, ideally 40–50 | same: 47.1 vs 10.0 |
| Longest static shot | **≤ 3 s** | same: 2.1 s vs 7.5 s |
| Hook type | one of: curiosity gap · visual disruption · negative warning · question · direct statement | `shortform-viral-analytics` taxonomy |

**This kills our old "cue every 2–3 s" rule.** A 33 s Short with cues every 2.5 s carries ~13 shots and fails CPM. V3 requires **20–26 shots** in 33 s, and the first cut before 1 s.

### 4.5 Hook bake-off

Five formulas, scored on sync / curiosity gap / clarity, plus a new fourth axis: **disruption** (does the first frame look unlike the feed?). Winner becomes the open; runner-up becomes the twist.

---

## 5. Engine 4 — Truth (claims, rights, policy)

### 5.1 Claims

Unchanged mechanics: every factual line classified, `validateClaims()`, modelled frames labelled. Add one rule: **every published-finding carries a URL and a year.** No exceptions.

### 5.2 Rights

`rights.json` per project: fonts, music, voice (incl. AI voice terms), textures, HDRIs, reference images. Unresolved = no publish.

### 5.3 Policy engine (new — this is a monetization gate, not a footnote)

Current rules that matter to us:

- **Inauthentic content** (renamed from *repetitious content*, effective 15 Jul 2025; clarified 16 Jul 2026): mass-produced, templated, minimal-effort content is not monetizable. Enforcement became channel-level, with a major wave in 2026.
- **AI disclosure**: required for realistic altered or synthetic content that could mislead. Clearly unreal visuals are exempt. Since May 2026 YouTube also labels detected undisclosed photorealistic AI itself.
- **Reused content**: still separate, still disqualifying.

**Per-video differentiation file** (`04-metadata/differentiation.md`), four lines that must be true:

1. What unique decision did we make in this video (angle, correction, data)?
2. What does this video show that no existing video shows?
3. What did we personally verify (sources read, numbers checked)?
4. Why is this episode materially different from the previous five?

If a line cannot be answered, the video is template content and we do not publish it. This is the difference between a channel that survives 2026 enforcement and one that gets flagged.

**Series rule:** recurring formats are fine **when every episode has its own idea**. Templated format + swapped noun = inauthentic.

---

## 6. Engine 5 — Learning

### 6.1 At 72 h

| Metric | Why | Diagnosis |
|---|---|---|
| Impressions + CTR | packaging | high impressions, low CTR → thumbnail/title |
| AVD + retention curve | structure | drop < 2 s → hook; drop at twist → no set-up; drop at end → broken loop |
| Views per swipe | first frame | low → the first frame is not a stop |
| Like/comment ratio | landing | low → promise not paid |
| Traffic split | discovery | browse-dominant → topic is broad; search-dominant → evergreen |

### 6.2 Thumbnail swap test (48 h)

YouTube has no true A/B. Replace the thumbnail at T+48 h, measure CTR in the next 48 h at comparable impressions. Log delta. Two swaps per month maximum, one variable at a time.

### 6.3 Confidence discipline

Every claim about our own performance carries sample size:

- 1 video = anecdote
- 5 videos = pattern with low confidence
- 15+ videos = usable rule

We do not rewrite the playbook on one data point. We do rewrite it on fifteen.

---

## 7. External script intake (how we handle a script you bring)

You will often hand me a script on a new topic. It does not go straight to the video agent. It goes through a 6-step conversion:

1. **Claim sweep** — every factual line classified; unsourced lines get sourced or labelled inference.
2. **Hook check** — is the first 2.5 s a disruption or a description? Descriptions get rewritten.
3. **Cadence check** — WPM, ASL, first-cut time, shot count. Script is re-blocked to hit the numbers.
4. **Promise chain** — thumbnail, first frame, payoff, proof aligned. Mismatch = rewrite, not a patch.
5. **Loop/ending check** — last line must return to frame 0 (Shorts) or resolve the open loop (long).
6. **Policy + rights sweep** — differentiation file, disclosure, no reused footage.

Output: a repaired `script-locked.md`, `claims.json`, `story.json`, plus a one-page **change log** listing every edit I made and why. You always see what changed.

---

## 8. Autonomy levels (what "autonomous ultra" actually means)

| Level | Behaviour | We are here |
|---|---|---|
| L0 | Human asks, agent answers | passed |
| L1 | Agent runs a defined pipeline on request | passed |
| L2 | Agent picks candidates, applies gates, presents ranked options | **now** |
| L3 | Agent runs the whole week unattended, escalates only failed gates | target in 30 days |
| L4 | Agent proposes its own topics, kills its own ideas, updates its own rules from data | target in 90 days |

L3 needs: scheduled radar, calibrated SI, swipe file, idea bank state machine.
L4 needs: 15+ published videos with retention data, and a written rule for how a rule changes.

Autonomy without calibration is just speed in the wrong direction. That is exactly how the kingfisher pick happened.

---

## 9. Studio data model (one folder, one truth)

```
/studio/
  CHANNEL-SHEET-monarch-cam.md
  CHANNEL-SHEET-extinct-life.md
  RULES.md                    # this playbook, condensed to rules
  SCARCITY-COHORT.csv         # 200 claims, calibrated
  SWIPE-FILE.csv              # measured niche winners
  IDEA-BANK.md                # state machine
  POSTMORTEMS.md
  SERIES/
    monarch-cam-series.json
    extinct-life-series.json
```

Idea Bank states: `seed → scanned → audited → packaged → scripted → handed-off → published → learned | killed | parked`.

Each row carries `owner`, `blocking_reason`, and `next_action_date`. Nothing sits in limbo.

---

## 10. Toolchain (V3 additions in bold)

| Area | Tool | License | Use |
|---|---|---|---|
| Outliers | our `outlier_scan.py` | own | scans, annotations transport |
| Outlier patterns | `NesDevr/youtube-content-analyzer` | — | recent-median, insufficient-data state |
| Velocity | `mrabr381/open-vidiq` | MIT | views/day, keyword lift |
| **Comments** | **`loook/yt-comment-miner`** | MIT | **demand mining, behavioural signals** |
| **Comments + transcript** | **`soorajramplum-netizen/consumer_tension`** | MIT | **tension extraction** |
| **Short-form benchmarks** | **`TassioSales/shortform-viral-analytics`** | — | **WPM sweet spot, hook taxonomy** |
| **Editing cadence** | **`riccivr/retention-analyzer`** | MIT | **CPM, ASL, first-cut time** |
| Thumbnails | `Cengineer00/thumbnail-scorer` | MIT | tie-breaker only |
| Heatmaps | `Dorian25/ytb-most-replayed` | — | where winners peak |
| Trends | `scavio-ai/trendscout-radar` | MIT | cross-platform spikes, key-gated |
| Virality honesty | `HYDERMAA/virality` | — | score bands + confidence language |
| Claim research | `jongan69/YouTubeResearchAI` | — | cited-report pattern |
| Agent skill libraries | `TubeLabHQ/youtube-research-skills`, `ScrapeCreators/social-media-research-skills` | — | pattern reference |

Not adopted: TRIBE/fMRI predictors (heavy, unvalidated for our scale), CTR ad models (`DeepCTR`), any scraping-based downloader loop.

---

## 11. Numbers we must hit (the 3x)

| Dimension | V2 reality | V3 target | How |
|---|---|---|---|
| Ideas audited per week | 3–5, eyeballed | **15–20, numeric** | radar + comment mining + calibrated SI |
| Kill rate before production | ~10% | **60–70%** | scarcity gate; most ideas should die early |
| Packaging pass rate | subjective | **all 12 checks + forced-choice win** | protocol |
| Script cadence | 144 WPM, cues 2–3 s | **165–180 WPM, ASL ≤1.5 s, cut <1 s** | re-blocked scripts |
| Claim defects at handoff | unknown | **0 unsourced factual lines** | claims gate |
| Policy risk | one-line note | **differentiation file per video** | policy engine |
| Time from idea to handoff | 2–3 sessions | **1 session per stage, 4 stages, no rework** | state machine + templates |
| Learning capture | none | **100% of publishes** | post-mortem template |

3x on quality comes from killing more ideas earlier, not from writing faster.

---

## 12. 30 / 60 / 90

**30 days**
- Scarcity cohort built (200 claims), SI validated against the kingfisher test case.
- Scanner upgraded to recent-median + velocity.
- Comment mining run on both channels, 10 signals each.
- Swipe file: 30 measured winners.
- Idea Bank live with states.

**60 days**
- Cadence gates in every script; first 6 publishes with post-mortems.
- Thumbnail swap tests logged.
- Series bible: 6-episode arc per channel.

**90 days**
- L3 autonomy: weekly pipeline runs unattended, escalates only failed gates.
- 15+ publishes → first real rules rewrite based on our own retention data.
- Decision: which channel becomes the main engine, which becomes the lab.

---

## 13. Definition of done — V3

An idea is *done* when it has: a calibrated SI, a verified gap, a locked thumbnail that passed 12 checks and a forced choice, a script inside cadence gates, a clean claims ledger, a differentiation file, a handoff folder, metadata, and a post-mortem within 72 h.

Anything less is not a finished project. It is an open loop with a deadline.

---

## 14. What we do next, in order

1. Build `SCARCITY-COHORT.csv` and validate SI on the kingfisher case (>70 required).
2. Upgrade the scanner to recent-median + velocity.
3. Run comment mining on both channels; write 10 demand signals each.
4. Rebuild the Idea Bank with states and real numbers.
5. Take the next script you bring, run it through §7, and return it fixed with a change log.
6. Thumbnail-first for the winning topic, then script, then Drive.

No pushes. Files here, packages to Drive when you say go.
