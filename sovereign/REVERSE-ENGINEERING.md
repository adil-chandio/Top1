# REVERSE ENGINEERING — the practical loop

Date: 1 Dec 2026 · Companion to `DESIGN-V2.md`. This is the part that touches real videos, not models of them.

---

## 0. What the market actually did, in numbers (not vibes)

These are published, dated measurements from November 2026. They are the reason the loop below is ordered the way it is.

| Finding | Figure | Source |
|---|---|---|
| Breakout faceless channels, Nov 2026 | **16 of 40 used a documentary format** — the single most common | glockmedia.com (Nov 2026) |
| Fastest breakout seen | true-crime documentary channel, **14 days old, 2 uploads, ~476,000 avg views, outlier score >140×** | same |
| Second case | disasters channel, **2 weeks old, 5 uploads, ~385,000 avg views** | same |
| Effort pattern | **half of channels under 1 month old had ≤ 12 videos** — they did not win by flooding | same |
| Format that worked | **long-form first** (15 min+ documentaries/explainers) | same |
| RPM reality | **$1.09–$8.09**, half between $2–$3 — niche beats views | same |
| Title length on million-view videos | small channels (<100K subs): **median 10 words / 56 chars** | overseeros.com, study of 15,316 million-view videos |
| Repeatability | median <100K channel has **1** million-view video; median 5M+ channel has **40** | same |
| Scripted vs unscripted retention | **40–60% vs 25–35%** | outlierkit (2026) |
| Pattern interrupt cadence | every ~90 s → **+15–25% average view duration** | outlierkit (2026) |
| 2026 distribution lever | **Hype** (viewer votes, channels <500K subs, first 7 days) | outlierkit / voclify (2026) |
| 2026 browse change | rewards **niche satisfaction** over raw channel size | same |

**Three conclusions we act on:**

1. **Format is the dominant variable** (documentary won 40% of breakouts), and a new channel can break out in **two weeks with five videos**. That is exactly the arbitrage SOVEREIGN scores.
2. **Do not model MrBeast.** Model channels within ~10× our size — their constraints are ours.
3. **One breakout is luck; three is a system.** The agent's job is to find the *repeatable mechanism*, not the video.

---

## 1. The loop (six steps, each with a real artifact)

```
① SCAN ──▶ ② PULL ──▶ ③ TEARDOWN ──▶ ④ DNA ──▶ ⑤ GAP ──▶ ⑥ BRIEF
   find      get the     measure the     measure    find the   one page
   outliers  transcript   structure       the format  distance   for the build
```

### ① SCAN — find the outliers, not the popular

A video is interesting when it beats **its own channel's median**, not when it has views.

```
outlier = views / channel_median_views
≥ 10x  → BREAKOUT   (study it)
3–10x  → strong     (note the mechanism)
< 3x   → baseline   (ignore)
```

Sources, in order of reliability: YouTube Data API v3 (counts, dates) → channel medians computed from that channel's own uploads → never a third-party "score" we cannot reproduce.

Also scan **new channels** directly: sort by upload date inside a niche and compute each channel's own median. A 14-day-old channel with 2 uploads and 476k average is invisible to "top videos" searches, which is precisely why it is a gap.

### ② PULL — get the words

`yt-dlp` for metadata, `jdepoix/youtube-transcript-api` 8,676★ MIT (pushed 2026-11-09) for captions. Captions are enough for structure. Audio download is only needed for pacing measurement (step ④) and stays on CI, never in this sandbox.

### ③ TEARDOWN — measure the structure

`sovereign/teardown.py` (built). For any transcript + metadata it reports:

- **hook**: first-sentence type, number presence in 0–5 s, time to first number, time to first "you", gap words in the first 30 s
- **body**: gap density, number density, metaphors, superlatives
- **twist**: position in %, and the line
- **loop**: overlap between the opening line and the closing line
- **title**: words/chars vs the 10-word / 56-char median
- **fixes**: rules it fails, ranked

Run against our own wolf script on 1 Dec 2026:

```
33.0s · 81 words · 147.3 wpm · ASL 6.23 · twist at 61%  ✓
FIX  no second-person address in the first 15s
FIX  ending does not return to the opening (loop overlap 0.00)
```

Two real defects, found in a script we had already called locked. That is the whole argument for building instruments instead of opinions.

### ④ DNA — measure the format itself

Run on CI (needs ffmpeg + a browser-free pipeline):

| Dimension | Tool | Output |
|---|---|---|
| cut rhythm | `Breakthrough/PySceneDetect` 5,714★ BSD-3 (2026-11-30) | cuts/min, median shot length |
| speech rhythm | `SYSTRAN/faster-whisper` 27,103★ MIT | words/sec, pause distribution, first-word time |
| visual grammar | `mlfoundations/open_clip` 14,299★ | palette envelope, composition centroid |
| text on screen | OCR on sampled frames | words/min of on-screen text |

Result is a vector, and "different from the format" becomes a distance instead of an adjective.

### ⑤ GAP — where to stand

Three distances, all required:

```
distance to the proven video   ≥ 0.65   (we are not a copy)
distance to our own last 3     ≥ 0.65   (we are not cloning ourselves)
idea-space crowding            in band   (near demand, not on top of it)
```

Then `curiosity.py` checks whether the copy sits in the information-density band, and `recon_score.py` runs the six gates. Three independent instruments must agree before a brief is written.

### ⑥ BRIEF — one page, one-way door

`sovereign/out/<date>-<slug>.brief.json`: the question, the structure, the mechanism category, the sources, the clone distance, the dead-by date (format window closes), and the three lines that must never appear (because they are the competitor's expression, not their idea).

---

## 2. Old viral videos — the second engine

The user's instinct is right and it is under-used: **an old hit is a validated demand signal with an expired format.** The procedure is the same six steps with one change at step ⑤:

| | New breakout | Old hit |
|---|---|---|
| what is cheap | the format | the **idea** |
| what is expensive | the idea (unproven) | the format (worn) |
| the move | proven idea × new format | **old idea × our format** |
| check | is the format still open? | is the idea still true, and is our format different enough? |

Old hits must also pass a **truth gate**: a 2019 viral claim may have been corrected since. The claim ledger decides, not the view count.

---

## 3. What runs where

| Step | This sandbox | GitHub Actions | Needs owner |
|---|---|---|---|
| ① scan | ✗ (no API key, hosts blocked) | ✓ Data API | — |
| ② pull | ✗ (youtube.com blocked) | ✓ yt-dlp / transcript API | — |
| ③ teardown | **✓ built, runs anywhere** | ✓ | — |
| ④ DNA | ✗ (no ffmpeg/browser) | ✓ | — |
| ⑤ gap | **✓ built (`recon_score.py`, `curiosity.py`)** | ✓ | — |
| ⑥ brief | **✓ built** | ✓ | — |
| calibration (Brier) | ✓ arithmetic | ✓ | **YouTube Analytics OAuth** |

So: the *judgement* layer runs here and in CI; the *seeing* layer needs CI; the *learning* layer needs the owner's analytics.

---

## 4. The anti-clone law, restated because it is the only real risk

```
TAKE      the question · the structure · the mechanism category · the fact that
          a number belongs in the first five seconds
NEVER     a sentence, a phrase, a metaphor, a shot, an edit, a voice, a face,
          a title's wording
```

A paraphrase is not a defence — it is the one thing that is both legally exposed and creatively dead. Rewrite from the claim ledger.

---

## 5. Next three builds

| # | Build | Why it is next |
|---|---|---|
| 1 | `ingest.py` + channel-median outlier scan on CI | without real data every score is still arithmetic on my guesses |
| 2 | `format_dna.py` (PySceneDetect + whisper + CLIP) | turns "the format" into a number |
| 3 | `calibrate.py` + Analytics OAuth | turns predictions into a track record |

---

## 6. Sources

- glockmedia.com — *Faceless YouTube Niches Breaking Out (November 2026 data)*, 40 breakout channels.
- overseeros.com — *We Studied 15,316 Million-View YouTube Videos* (Aug 2026).
- outlierkit.com — *YouTube Growth Strategy for Small Channels (2026)*; *YouTube Script Writing 2026* (scripted 40–60% vs 25–35%, +15–25% AVD per 90 s interrupt).
- voclify.io — *YouTube Algorithm for New Channels 2026* (Hype, satisfaction signals, channel-level patterns).
- prepublish.ai — *The First 30 Seconds* (0–5 / 5–15 / 15–30 phase split).
- GitHub API figures read 1 Dec 2026 (stars, licence, last push).
