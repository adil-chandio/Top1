# SOVEREIGN v2 — what "invincible" actually requires

Date: 1 Dec 2026 · Status: specification, with one layer already built
Scope: `sovereign/` only. Nothing here touches the studio.

---

## 0. First, be brutal about v1

`recon_score.py` is a good instrument with a serious limitation: **every input is typed in by a human.** Its numbers are arithmetic on my own guesses. It cannot see a format. It cannot read a competitor. It cannot tell whether a title is too vague or too precise. It scores the map, not the territory.

That is fine as a phase 1. It is not invincible. Here is what invincible means concretely: **the agent measures the world, states its uncertainty, and is proved wrong or right by outcomes.**

---

## 1. The four breakthroughs (everything else is plumbing)

### B1 — Format DNA: measure the format, don't describe it

Nobody in this niche extracts format objectively. They watch videos and say "stickman feels fast". Invincible version: take the 20 best-performing videos in a format, and extract a **numeric fingerprint** from the pixels and the audio.

| Dimension | Tool (verified) | What it yields |
|---|---|---|
| Cut rhythm | `Breakthrough/PySceneDetect` 5,714★ BSD-3, pushed 2026-11-30 | cuts per minute, shot-length distribution, median shot |
| Speech rhythm | `SYSTRAN/faster-whisper` 27,103★ MIT | words/sec, pause distribution, first-word time |
| Visual grammar | `mlfoundations/open_clip` 14,299★ | palette envelope, composition centroid, subject scale |
| Text density | OCR pass on sampled frames | on-screen words per minute |

Output: a vector per format, e.g.

```
stickman-crime: cuts/min 34.2 · median shot 1.71s · speech 3.10 w/s
                first word 0.00s · palette luma 38 · accent cyan
                on-screen words/min 12
```

Now "the format" is a measurement, and **divergence is a distance** — the same way `thumb_score.py` made thumbnail quality measurable instead of arguable. This is the single biggest upgrade available.

### B2 — Curiosity is an optimum, not a maximum

This is where our v1 model is *wrong*, and the research is unambiguous:

- Loewenstein (1994), information-gap theory: curiosity rises with the gap and then **falls** when the gap becomes too large or too vague — an inverted U.
- Aubin Le Quéré & Matias (2025), *Scientific Reports*: meta-analysis of **8,977 headline A/B tests**. The concreteness→CTR relationship is **curvilinear**. Vague headlines improve when made more concrete; concrete headlines get *worse* when made more concrete still.
- Same literature, news-style headlines: each additional negative word ≈ **+2.3% CTR**, each positive word ≈ **−1%**.

So "make it as mysterious as possible" is a losing strategy, and "say exactly what happens" is also losing. **There is a band, and copy should be steered into it.** That is what `curiosity.py` does (built, see §4).

Consequence for E2 PSYCHE: `curiosity` stops being a 0–5 vibe and becomes a **position on a curve**, with a signed correction ("add one concrete detail" / "remove a number").

### B3 — Novelty as distance in idea-space, not word overlap

Word overlap says "wolf pup found in ice" and "a mummified pup pulled from permafrost" are different. They are the same idea. Embedding distance says so.

- `huggingface/sentence-transformers` 19,321★ Apache-2.0, pushed 2026-12-01.
- Build a corpus: every competitor title+description in the niche, plus all our own past ideas.
- For a candidate: **k-nearest-neighbour distance** to the corpus = how crowded this idea-space cell is; and the distance to *proven* ideas = how far the gap is from demand.

The gap rule becomes geometric:

```
too close to proven idea   → derivative, clone risk
too far from proven idea   → no proven demand, cold start
the band between them      → the gap
```

That is the mathematically honest version of "hatke kuch, par chalta hua".

### B4 — Calibration: the agent must know when it is wrong

Every score gets a prediction attached ("this will land in the top 10% of the channel's videos") and is later checked. Two numbers, reported publicly in the slate:

| Metric | What it punishes |
|---|---|
| **Brier score** | confident and wrong |
| **Calibration curve** | systematic optimism (we say 70%, it happens 40%) |

An uncalibrated predictor that always says "this will go viral" is worse than no predictor, because it launders bad decisions as data. These two numbers are the entire difference between a research tool and a horoscope.

---

## 2. The seven layers of v2

```
L1 INGEST   → L2 DNA    → L3 NOVEL  → L4 PSYCHE → L5 FORECAST → L6 SLATE → L7 CALIBRATE
   │            │             │            │            │            │           │
 sources     format        embedding    curiosity     window      5 ranked    Brier +
 + dates     vectors       distance     optimum      decay       + brief     curve
```

| Layer | Job | Verified tool | We build | Gate |
|---|---|---|---|---|
| **L1 INGEST** | pull the world, with dates | YouTube Data API v3; `yt-dlp` 211,507★; `jdepoix/youtube-transcript-api` 8,676★ MIT; Wikidata/Wikipedia pageviews (no key); `blazickjp/arxiv-mcp-server` 3,315★ Apache-2.0 for science topics | `ingest.py`: one JSON per day, every number with `fetched_at` and `source` | any number without a source = `null`, never estimated |
| **L2 DNA** | format fingerprint | PySceneDetect, faster-whisper, open_clip | `format_dna.py` | ≥ 15 videos per format before a fingerprint is trusted |
| **L3 NOVEL** | idea-space distance | sentence-transformers | `novelty.py` | distance band enforced, not a single threshold |
| **L4 PSYCHE** | trigger + curiosity optimum | — (psychology, not a repo) | `curiosity.py` ✅ built, `psyche.py` | vetoes absolute; curiosity in band |
| **L5 FORECAST** | format window + decay | — | `window.py`: logistic saturation fit on channels-using over time | window < 0 → KILL |
| **L6 SLATE** | 5 ranked, one brief | — | `slate.py` + `out/*.brief.json` | one-way door preserved |
| **L7 CALIBRATE** | prove or disprove | — | `calibrate.py`: Brier + reliability bins | reported every cycle, no exceptions |

### L5 deserves a sentence

A format does not decay linearly. Adoption is logistic: slow, then everyone at once, then dead. Fitting a logistic to *channels-using vs time* gives the **inflection point and the saturation date**. That converts G6 ("≤ 5 production days") from a rule of thumb into a deadline with a date on it: *"this window closes around 14 January"*.

---

## 3. What is blocked, stated plainly

| Wanted | Status | Why |
|---|---|---|
| TikTok / Instagram / Reddit scraping | **blocked** | hosts unreachable from this environment; inventing their numbers would poison every downstream score |
| Google Trends via `pytrends` | **dead** | `GeneralMills/pytrends` is **archived** (last push 2024-08-10, 152 open issues). Do not build on it |
| Real CTR / retention | **needs owner OAuth** | YouTube Analytics API. Without it L7 can only score *pre-publish* predictions against *published* outcomes we type in — which is still useful, but it is not autonomy |
| Thumbnail CTR prediction model | **does not exist** | GitHub search for "thumbnail CTR prediction" returns essentially nothing (one repo, 0★). That is not a gap in the market — it is a research problem. We do not pretend to solve it; we measure the proxies that do exist (saliency, contrast, legibility, distinctness) |

---

## 4. Built this pass

`sovereign/curiosity.py` — the curiosity-optimum scorer for titles and thumbnail copy.

- Estimates **information density per word** from a lexicon (numerals, units, physical nouns vs abstract nouns, vague deictics, superlatives). The working band is **0.05–0.30** density; outside it the tool returns a signed correction.
- Places the copy on the inverted-U curve, returns the **signed correction**: `add_concrete_detail` or `remove_detail`, with the distance to the band.
- Flags the researched failure modes: question-mark stacking, superlatives without a referent, vague "this/that" with no anchor.
- Pure stdlib, exit-coded, `--json`.

It exists because our v1 model rewarded maximum mystery, and 8,977 A/B tests say that is wrong above the optimum.

**First run against our own packaging (1 Dec 2026):**

| Copy | Density | Verdict |
|---|---:|---|
| `THEY FOUND THIS IN THE MUD` | 0.08 | in band |
| `IT HAS NO SHELL YET` | 0.10 | in band |
| `Her Eyes Are the Only Thing Missing` | 0.14 | in band |
| `The Shell Takes Longer Than the Egg` | 0.29 | in band, no gap marker |
| `57,000 Years Old. Her Fur Is Still Perfect.` | **0.43** | **too dense** — remove one number |
| `One Egg: 25 Hours. The Shell Alone: 20.` | **1.00** | **too dense** — two numbers compete |

That is an uncomfortable result about two titles we shipped hours earlier, which is the point of building the instrument. Caveat: the band comes from news-headline data; a curiosity-Science genre may tolerate more numbers, so the honest next step is to move the band only when our own cohort data says to.

---

## 5. Build order

| Phase | Deliverable | Effort | Depends on |
|---|---|---|---|
| 2a | `curiosity.py` | done | — |
| 2b | `ingest.py` — Data API + pageviews, dated JSON | 1 day | API key in Actions |
| 2c | `novelty.py` — embedding distance (sentence-transformers in CI, TF-IDF fallback locally) | 1 day | corpus from 2b |
| 2d | `format_dna.py` — PySceneDetect + whisper + open_clip over 20 videos | 2 days | yt-dlp, ffmpeg (CI only) |
| 2e | `window.py` — logistic saturation → closing date | half day | 3 cycles of 2b data |
| 2f | `slate.py` + `calibrate.py` | 1 day | everything above |

---

## 6. Sources (verified this pass)

**Repositories** — all figures read from the GitHub API on 1 Dec 2026:

| Repo | ★ | Licence | Pushed |
|---|---:|---|---|
| `jdepoix/youtube-transcript-api` | 8,676 | MIT | 2026-11-09 |
| `Breakthrough/PySceneDetect` | 5,714 | BSD-3 | 2026-11-30 |
| `MaartenGr/BERTopic` | 7,989 | MIT | 2026-11-27 |
| `huggingface/sentence-transformers` | 19,321 | Apache-2.0 | 2026-12-01 |
| `mlfoundations/open_clip` | 14,299 | NOASSERTION | 2026-11-30 |
| `plemeri/InSPyReNet` | 794 | MIT | 2025-05-14 |
| `blazickjp/arxiv-mcp-server` | 3,315 | Apache-2.0 | 2026-11-14 |
| `GeneralMills/pytrends` | 3,730 | — | **archived** |

**Research**

- Loewenstein, G. (1994). *The Psychology of Curiosity.* Psychological Bulletin 116, 75–98. — information gap, inverted U.
- Aubin Le Quéré, M. & Matias, J. N. (2025). *When curiosity gaps backfire: effects of headline concreteness on information selection decisions.* Scientific Reports — meta-analysis of **8,977** headline experiments, **curvilinear** concreteness↔CTR.
- Scott, K. (2021). *You won't believe what's in this paper! Clickbait, relevance and the curiosity gap.* Journal of Pragmatics 175, 53–66. — which parts of speech open a gap (superlatives, definite determiners) while supplying no content.
- Venneti, L. et al. (2018). *How Curiosity can be modeled for a Clickbait Detector.* arXiv:1806.04212 — computational features for gap intensity.
- Pinto, H., Almeida, J., Gonçalves, M. (2013). *Using early view patterns to predict the popularity of YouTube videos.* WSDM '13 — early velocity as a predictor, the basis for L5's decay model.
