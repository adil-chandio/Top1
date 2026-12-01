# MONARCH SOVEREIGN — the recon, psychology and packaging division

**Space:** `sovereign/` — a separate, isolated folder. No imports from the studio, no writes into it. Boundary enforced by `tests/test_isolation.py`.
**Purpose:** not to make videos. To find, before anyone else does, the **format gap** where a proven idea has not yet been told in a new visual language — and to convert that gap into a slate of 5 films with measured confidence.

This is a **separate agent** from `director-producer-os`. The director makes a film beautiful. This one decides **which film is worth making at all**, and in **what format**, and **why a human will not scroll past it**.

---

## 0. The law this exists because of

Every boom on YouTube looks like a content boom. It is never a content boom. It is a **format boom**:

| Format arrives | What the winners did | What the losers did |
|---|---|---|
| Stickman animation | Took **already-proven ideas** (crime psychology, survival, money), rewrote the script to fit stickman pacing, and published into a niche where the format was **days old** | Made *new* ideas in the *old* format, or copied the top stickman video shot-for-shot |
| Iceberg / tier-list | Re-cut existing libraries into one ranked image | Made another listicle with the same list |
| X-Ray anatomy | Explained the **same textbook facts** with a new visual grammar | Explained new facts badly |
| ASMR restoration | Reused **existing objects**, changed only the sound design | Bought new objects, kept old sound |

**The formula in one line:**
> Proven idea (demand already exists) × New format (attention is cheap) ÷ Clone risk = arbitrage.

The old pipeline optimises a video. This one optimises **timing**.

---

## 1. The five engines

```
                    ┌──────────────────────────────────────────┐
                    │  E1  SIGNAL — format radar               │
                    │  what is new, and how new is it really   │
                    └───────────────┬──────────────────────────┘
                                    │
   ┌────────────────┐   ┌───────────▼───────────┐   ┌────────────────┐
   │ E2 PSYCHE      │   │  E5 SLATE             │   │ E3 CANNIBAL    │
   │ 12 triggers,   │──▶│  ranked 5, one pick   │◀──│ proven ideas   │
   │ measured       │   │  by the owner         │   │ × new format   │
   └────────────────┘   └───────────┬───────────┘   └────────────────┘
                                    │
                    ┌───────────────▼──────────────────────────┐
                    │  E4 LENS — thumbnail grammar miner        │
                    │  what this format's winners actually show │
                    └───────────────┬──────────────────────────┘
                                    │
                    ┌───────────────▼──────────────────────────┐
                    │  HANDOFF → director-producer-os (V15)     │
                    │  director-plan.json → linter → render     │
                    └──────────────────────────────────────────┘
```

### E1 — SIGNAL (format radar)

**Question:** is this format actually new in *our* niches, or does it just feel new to me?

Measured per format, per niche:

| Metric | How it is read | What it tells us |
|---|---|---|
| `format_age_days` | first appearance date of the visual grammar in the niche | under ~120 days = still cheap |
| `channels_using` | distinct channels with >100k views in this format | ≤ 6 = gap still open |
| `top_views` | best performer in format | proves the format *can* travel |
| `views_per_day` | top performer's velocity | is it still rising or already decaying |
| `idea_coverage` | how many of our candidate ideas already exist *in this format* | the arbitrage map |

**Rule:** a format is only "new" if it is new **in the niche**, not on the platform. Stickman was old on YouTube and brand new in crime-psychology.

**Source discipline:** official YouTube Data API v3 only for counts and dates. No scraping of blocked hosts, no invented numbers. If a number cannot be fetched, the field stays `null` and the candidate is marked `unverified` — never estimated.

### E2 — PSYCHE (the human layer, not the algorithm layer)

The user's instinct is correct: YouTube does not run on "good video", it runs on **a nervous system deciding whether to spend the next second**.

Twelve triggers, each scored 0–5, each with a **measurable proxy** so it is not vibes:

| # | Trigger | What it actually is | Measurable proxy |
|---|---|---|---|
| 1 | **Cognitive violation** | the world behaves against physics/expectation | frame contains something physically impossible or inverted |
| 2 | **Threat detection** | the brain's priority queue #1 | subject near/at danger without showing gore |
| 3 | **Curiosity gap** | a question the viewer can state in their own words | thumbnail+title produce one unanswered question ≤ 12 words |
| 4 | **Pattern break** | novelty signal in the first 400 ms | first frame differs from the niche's visual baseline (measured, not guessed) |
| 5 | **Loss aversion** | "this is disappearing / already gone" | scarcity framing in copy or frame |
| 6 | **Identity threat** | "people like me would fall for this" | second-person framing that implicates the viewer |
| 7 | **Awe / scale violation** | something too big/small to be true | scale reference inside frame |
| 8 | **Social proof of strangeness** | "millions already looked" | count framing, never faked |
| 9 | **Unfinished action** | motion caught mid-event | frame frozen at the moment before resolution |
| 10 | **Taboo proximity** | edge of what is normally shown | kept inside brand safety, never disgust bait |
| 11 | **Recognition** | "I have seen this object my whole life, I never knew" | everyday object + hidden mechanism |
| 12 | **Justice/order** | something wrong that can be set right | cause-and-effect promise |

**Hard vetoes:** `disgust_bait`, `pest_filth`, `fake_found_footage`, `gore`, `shock_for_shock`. One veto = candidate dead regardless of score. The channel's brand safety is not negotiable for a view.

**Ceiling rule:** fear and shock are the cheapest triggers to write and the fastest to decay an audience. The slate must keep **≥ 60% of its weight in curiosity, recognition, awe and justice** — the durable four.

### E3 — CANNIBAL (idea arbitrage)

The engine that the stickman winners ran unconsciously:

```
proven idea  ×  new format  ÷  clone distance
```

- **Proven idea:** has already travelled (baseline ≥ 500k views, ≥ 6 months old, demand validated by someone else's money).
- **New format:** from E1, still cheap.
- **Clone distance:** measured against (a) the format's fingerprint, (b) our own last 3 films, (c) the specific video we learned the idea from. **≥ 0.65 required.**

**Legal line, stated plainly:** an idea, a fact, a mechanism and a genre are **not** copyrightable. A script, a shot sequence, a voice, a title and an artwork **are**. So the rule is:

> We take the **idea** and the **question**. We never take the **words, the shots, the edit or the face**.

This is also why the copy is rewritten from the claim ledger, not paraphrased from the competitor's script — paraphrasing is the one thing that is both legally risky and creatively dead.

### E4 — LENS (thumbnail grammar miner)

Not "find good thumbnails". Find **the visual grammar of this format**, then break it in exactly one place.

Outputs, per format:
- the dominant composition (subject size, position, background family)
- the palette envelope actually used (measured luma/contrast/saturation, using `thumb_score.py` metrics)
- the copy pattern (word counts, which line carries the noun)
- **the one deviation** we will use to be recognisable-but-different

Then every concept is scored by `thumb_score.py` before it is rendered. No exceptions.

### E5 — SLATE (the only thing the owner sees)

Every cycle produces **5 candidates, ranked**, each with:

```
ID · one-line idea · format · arbitrage index · verdict · the blocking gate if any
```

The owner picks one. Nothing else is asked of them. That is the whole interface.

---

## 2. The arbitrage index

```
P = idea proof        = clamp(log10(baseline_views) / 8, 0, 1)
N = format novelty    = f(age_days, channels_using, top_views)
Y = psyche intensity  = weighted trigger sum, durable four weighted 1.25×
C = clone risk        = 1 − clone_distance
K = cost              = production_days

A = (P^0.9 × N^1.1 × Y^1.0) / ((1 + C) × (1 + K/5)) × 2.9
```

The `2.9` is a **calibration constant**, not a magic number. It is solved so the three anchor cases below land where their evidence says they belong. It will be replaced by real CTR/retention once L4 is possible.

| Anchor case | Expected | Measured by the tool |
|---|---|---|
| proven idea, format < 60 days, ≤ 3 channels, clean psyche, 2–3 days | **LAUNCH**, ~0.62–0.70 | `silent-broll-essay` 0.624 · `xray-everyday-object` 0.621 |
| same but 3 channels and mid-weight psyche | **WATCH**, ~0.55–0.62 | `stickman-crime-psych` 0.619 |
| high score but a veto trigger or unproven claim | **KILL regardless of score** | `ai-brainrot-shock` 0.876 → KILL (G3) · `unverified-rumor` 0.567 → KILL (G5) |
| stale format, crowded | **KILL**, under 0.20 | `iceberg-money` 0.113 (G2 + G4) |

**Why the exponents:** novelty is weighted above demand (a proven idea in a stale format is worth less than a proven idea in a fresh one), and cost sits in the denominator because a 3-day film that indexes 0.70 beats a 10-day film that indexes 0.72.

**Verdicts**

| A | Verdict | Meaning |
|---|---|---|
| ≥ 0.62 | **LAUNCH** | build it now, this cycle |
| 0.50–0.62 | **WATCH** | re-score in 14 days; the format may ripen or die |
| < 0.50 | **KILL** | not this cycle, and say why |

## 3. Gates (all must pass before LAUNCH)

| Gate | Test | Fail means |
|---|---|---|
| G1 demand | baseline_views ≥ 500,000 | nobody has proven anyone wants this |
| G2 novelty | channels_using ≤ 6 **and** format_age_days ≤ 120 | the gap is already closed |
| G3 safety | zero veto triggers | kill, no discussion |
| G4 clone | clone_distance ≥ 0.65 | we would be a copy, not a format play |
| G5 truth | claim_confidence ≥ 0.80 | we cannot prove it on screen |
| G6 feasibility | production_days ≤ 5 | the format boom will be over before we ship |

G6 is the one everyone ignores. A format gap has a **window**, and a 3-week production inside a 6-week window is a wasted film.

---

## 4. Cadence

| When | What runs |
|---|---|
| Daily (03:17 UTC, existing workflow) | cohort refresh + audits |
| Daily | **radar pass**: new formats detected in the 3 channels' niches, scored, written to `research/recon/formats-YYYYMMDD.json` |
| Weekly | **slate**: 5 ranked candidates → owner picks 1 |
| Per pick | brief → script (with `script_audit.py`) → thumbnail (with `thumb_score.py`) → V15 director-plan (+`prestige_gate`) → `director_linter.py --require-prestige` → render |

**Autonomy level this unlocks:** L3 — the system proposes; the owner only chooses. L4 (self-correcting weights) still needs real CTR/retention from YouTube Analytics, and that needs the owner's OAuth.

---

## 5. What plugs into what

```
SOVEREIGN (isolated)                 STUDIO (separate, never imported)
  recon_score.py                          director-producer-os
  format_radar.py         ──brief──▶      director-plan.json
  lens (thumb grammar)                    director_linter.py
                                          render-v6-imax.yml

  one-way door: sovereign/out/<date>-<slug>.brief.json
  production reads it, may ignore it, never writes back
```

Existing instruments are reused, not duplicated: `outlier_scan.py` (cohort), `thumb_score.py` (thumbnails), `script_audit.py` (pacing), `director_linter.py` (anti-clone).

---

## 6. Build order

| Phase | Deliverable | Effort | State |
|---|---|---|---|
| 1 | `recon_score.py` — arbitrage index + 6 gates, offline, testable | done | **built** |
| 1b | `tests/test_isolation.py` — boundary test, proven to fail on violation | done | **built** |
| 2 | `format_radar.py` — format detection from Data API pulls, writes candidates | 1 day | next |
| 3 | `lens.py` — thumbnail grammar miner over a format's top 20 | 1 day | planned |
| 4 | `slate.py` — weekly 5, ranked, one JSON the owner reads | half day | planned |
| 5 | wire into Actions + the existing nightly audit | half day | planned |

---

## 7. Honesty rules for this division

1. Every number is fetched or `null`. Never estimated, never rounded up to look impressive.
2. A trend claim needs a date and a source, or it does not go in the slate.
3. The psychology table is a model of why humans click — not a licence to bait. Vetoes are absolute.
4. If the radar finds nothing, the slate says **"no gap this week"**. An empty slate is a valid answer; a padded slate costs a channel its trust.
