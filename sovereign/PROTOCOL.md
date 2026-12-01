# SOVEREIGN-5 — the full structure, start to finish

**SOVEREIGN-5** is the name of this pipeline: five stages, one command,
a hard stop after each. `market → forensic → idea → script → brief`.

You say one line: **"`monarch-cam` ka extinct-life niche start karo."**
Everything below is what happens next, in order, and where you have to speak.

---

## 0. What you give me (once per channel)

| You give | Example | Why |
|---|---|---|
| channel name | `monarch-cam` | whose film this is |
| niche | `extinct-life` | 60% of the scan |
| 4–6 keywords | `frozen animal found, ice age animal, mummified animal` | the exact search band |
| 3 adjacent niches | `deep sea, cave discoveries, ancient dna` | the 30% |
| 2 overall topics | `most viewed this month, biggest science channels` | the 10% |

Everything else is decided by the system, and every decision is written to
`sovereign/missions/<date>-<niche>/state.json` so nothing is remembered by memory alone.

---

## The five stages

```
S1  market scan      → you approve
S2  evergreen boom   → you approve
S3  thumbnail + idea → you approve
S4  script           → you approve
S5  compose          → plan.json, handoff to the studio
```

After each stage the system prints `permission: mission.py approve` and **stops**.
Nothing advances, nothing runs on a timer.

---

## S1 — market scan (60% / 30% / 10%)

**Runs:** `ingest.py` (YouTube Data API) + `signals.py rss` (free, unlimited)
+ `signals.py suggest` (free, real search demand)

**Finds:**

| Column | Meaning |
|---|---|
| outlier = views ÷ that channel's own median | how far above its own normal the video went |
| uploads/month (RSS) | is the channel a volume machine, a cadence channel, or a lottery |
| median ÷ max | 21× = every video works · 185× = one video carrying the channel |
| demand phrases | what people actually type, not what we assume |

**You see:** a ranked table + 3 engines + demand list.
**You decide:** is this market worth entering, and with which angle.
**Artifact:** `s1-market.md`

---

## S2 — evergreen boom

**Runs:** a 3-year pull (`--days 1095`), filtered to videos older than 365 days
that still out-view their channel's median by 10× or more. Then `teardown.py`
on each transcript.

**Finds:** why an old video keeps working — hook type, number-in-5-seconds,
time-to-"you", twist position, loop overlap, title length vs the benchmark.

**You see:** the device list, with the numbers attached to each device.
**You decide:** which device we steal.
**Artifact:** `s2-evergreen.md`

---

## S3 — thumbnail + idea

**Runs:** cohort thumbnails through `thumb_score` (luma, contrast, 168 px
survival) + `novelty.py` (is this idea already made?) + `curiosity.py` (is the
copy in the optional band?).

**You see:** 3 ideas, each with a title, a thumbnail direction, a novelty
number and a curiosity number.
**You decide:** the idea. **You pick the thumbnail** — never me.
**Artifact:** `s3-ideas.md`

---

## S4 — script

**Runs:** transcript teardowns of the cohort grouped by tier and age +
`proof.py` on every factual claim.

**You see:** the script, plus a proof table: claim → paper → DOI → retracted?
**You decide:** approve, or send back.
**Artifact:** `s4-script.md` + `claims.json`

---

## S5 — compose

**Runs:** everything above, assembled. No new research, only assembly and the
final arithmetic: does this film clear the gates it was measured against.

**Outputs:**

```
plan.json     ← the only thing that leaves SOVEREIGN
  idea · title · thumbnail direction · script · shot list · proof table
```

**You decide:** go to production, or stop.

---

## Then the studio takes over (and never writes back)

```
plan.json  →  director-plan  →  render-v6-imax  →  metadata  →  upload
                 (studio)        (studio)         (studio)
```

SOVEREIGN never imports studio code and never writes into `tools/` or
`projects/`. A test fails the build if it tries. The plan is a one-way door.

---

## What is built, right now, honestly

| Stage | Engine | Data needed | Status |
|---|---|---|---|
| S1 | `ingest.py` + `signals.py` | API key (have) + free signals | **working, real data** |
| S2 | `ingest.py --days 1095` + `teardown.py` | one dispatch, 3-year window | engine ready, pull not run |
| S3 | `novelty.py` + `curiosity.py` + thumb scoring | thumbnails downloaded | scorers ready, download not built |
| S4 | `teardown.py` + `proof.py` | transcripts | both working, cohort not pulled |
| S5 | `mission.py` | S1–S4 approved | composes when the above exist |

---

## The clock

| Stage | Machine time | Your time |
|---|---|---|
| S1 | 2 min | 2 min to read |
| S2 | 5 min | 5 min |
| S3 | 10 min | 10 min |
| S4 | 15 min | 10 min |
| S5 | 2 min | 2 min |

Roughly **40 minutes of machine work** from "start this channel" to a plan with a
proof table. The rest is your decisions.

---

## The rule that makes it invincible

Every stage must leave behind a **number with a source**, not an opinion.
If a number is missing, the stage says `blocked` and stops — it does not
approximate, because a plan built on invented numbers is worse than no plan.
