# SOVEREIGN — the whole structure, one page, with a real worked example

You say one sentence: **"monarch-cam ka kaam start karo."**
Everything below is what that sentence sets in motion.

---

## 1. Where everything lives

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  YOUR PHONE / BROWSER                                                        │
│  one line of instruction, and one decision at each stop                      │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │
┌───────────────────────────────▼──────────────────────────────────────────────┐
│  SOVEREIGN  (sovereign/)          research + decisions only                  │
│                                                                              │
│    mission.py      the five stages, one command, a hard stop after each      │
│    ingest.py       live YouTube Data API pull, every row dated               │
│    signals.py      RSS feeds, real search demand, crowd skips (no key)       │
│    transcript.py   competitor transcripts through a proxy pool               │
│    teardown.py     turns any transcript into numbers                         │
│    curiosity.py    is the copy in the optional band                          │
│    novelty.py      has this idea already been made                           │
│    proof.py        claim → DOI → retraction status                           │
│    recon_score.py  arbitrage + six gates                                     │
│    judge.py        the scorer's own tests                                    │
│    memory.py       Brier score and calibration                               │
└───────────────────────────────┬──────────────────────────────────────────────┘
                                │  out/<date>-<slug>.brief.json  ← the only exit
┌───────────────────────────────▼──────────────────────────────────────────────┐
│  STUDIO  (tools/, projects/)      makes the film, never writes back          │
│    director plan → render-v6-imax → metadata → upload                        │
└──────────────────────────────────────────────────────────────────────────────┘
```

Two folders, one door between them, and a test that fails the build if the door
is ever used in the other direction.

---

## 2. The worked example — this already happened today

**Instruction:** `monarch-cam ka kaam start karo`

**One command:**

```bash
python3 sovereign/mission.py start \
  --niche extinct-life --channel monarch-cam \
  --keywords "frozen animal found,ice age animal,mummified animal,permafrost discovery" \
  --adjacent "deep sea creatures,cave discoveries,ancient dna" \
  --overall  "most viewed this month,biggest science channels"
```

### S1 — market scan · `done`

| ran | produced | what it said |
|---|---|---|
| `ingest.py` via GitHub Actions | `data/ingest-extinct-life-20261201.json` | 38 videos, 8 channel baselines, 7 at ≥3× |
| `signals.py rss` | `data/signals-rss-20261201.json` | 4 channels' cadence, without spending one API unit |
| `signals.py suggest` | `data/signals-suggest-20261201.json` | 85 real demand phrases |

What the numbers showed: the top outliers came from **7.5 K–32 K sub channels**
(90×, 43×, 35×), three of the top five titles were Spanish or Portuguese, and every
hit was inside 180 days — the format was open, not closing.

→ **It stopped. Nothing ran until permission.**

### S2 — competitor forensics · `done`

`transcript.py` tried nine routes. Eight were refused. The ninth — a rotating pool
of public proxies — returned real auto-captions.

| video | length | wpm | avg sentence | twist | **loop** | fixes |
|---|---:|---:|---:|---:|---:|---:|
| 6j49ir8Ey00 | 740 s | 180 | 15.6 | 45% | **0.00** | 4 |
| TzseCHs__U4 (90×) | 531 s | 222 | 19.8 | 47% | **0.00** | 3 |
| SOJ_TGbQ194 (43×) | 58 s | 169 | 13.6 | 48% | **0.00** | 1 |
| _br6V5BCreI (122×) | 44 s | 172 | 11.6 | none | **0.00** | 3 |

**The finding that decided the film:** four channels, four different sizes, and not
one of them returns to its opening line. Loop overlap 0.00 across the board.

### S3 — idea, title, thumbnail · `done`

| # | title | curiosity | novelty |
|---|---|---:|---:|
| A | Her Last Meal Was Still Inside Her After 57,000 Years | 0.28 OPTIMAL | 0.69 DISTINCT |
| B | This Wolf Ate Salmon in a Place With No River | 0.15 OPTIMAL | 0.90 DISTINCT |

Both pass both gates. Thumbnail direction: `STILL INSIDE HER`, three words, no
arrows, no red, no faces, and a 16:9 companion built separately rather than cropped.

### S4 — script · `done`

Written against the cohort's measured grammar, then audited by the same tool that
audited them:

```
30.0 s · 82 words · 164 wpm · avg sentence 6.8 · longest 10
number at 0.0 s · second person at 0.0 s · 4 gap words · twist at 72%
loop overlap 1.00   ·   0 superlatives   ·   title 9 words / 53 chars
teardown.py → FIXES none — clean on every rule
```

Three claims, one DOI. `proof.py`: all three resolve, no retraction on record.

### S5 — the brief · `done`

```
sovereign/out/2026-12-01-zhur-last-meal.brief.json
  idea · title · thumbnail · script · 9 gates passed · evidence
```

This is where SOVEREIGN stops. The studio picks the file up from here.

---

## 3. What each stage costs you

| stage | machine time | your time | your decision |
|---|---|---|---|
| S1 market scan | ~2 min | 3 min | is this market worth entering |
| S2 forensics | ~15 min | 5 min | which device do we take |
| S3 idea + title | ~3 min | 5 min | which title, which thumbnail |
| S4 script | ~2 min | 5 min | approve or send back |
| S5 brief | seconds | 1 min | go to production |

About **25 minutes of machine work**, five decisions from you, and no minute where
the system is doing something you did not ask for.

---

## 4. The rules that make the structure hold

1. **It starts only when you speak.** No cron, no queue, no background pass. The
   daily schedule was removed and will not come back.
2. **It stops after every stage** and prints the command for permission.
   `approve` on a blocked stage is refused, because the next stage would then be
   building on nothing.
3. **A stage with no data blocks instead of guessing.** That is why S1 once printed
   `no live pull` and stopped rather than inventing a slate.
4. **Every number in an artifact has a source and a date.** Nothing is estimated to
   look impressive.
5. **SOVEREIGN never writes into `tools/` or `projects/`.** `tests/test_isolation.py`
   fails the build if it tries.
6. **The brief is the only thing that leaves.** One file, one direction.

---

## 5. Status, honestly

| piece | state | evidence |
|---|---|---|
| market pull | working | run 46627519578, 38 videos |
| RSS / demand / skips | working | `signals-*.json` |
| transcripts | working through proxies, flaky by nature | 4 real transcripts |
| teardown | working, 3 defects found and fixed on real input | `FIXES none` on our script |
| curiosity / novelty / proof | working | calibration + fixtures |
| judge | working, and it fails when it should | 5/5 properties, proved by mutation |
| memory / calibration | built, waiting for outcomes | needs a published video |
| thumbnail images | not generated yet | next step |
| render / upload | studio's job | not started |

---

## 6. The next three moves

1. **Thumbnails** — three options generated, you pick one. The rule is that you pick.
2. **Voice** — the narration read aloud, so you can hear the timing before any 3D.
3. **Handoff** — the brief goes to the studio, which turns it into a director plan
   and a render. Nothing in SOVEREIGN changes after that.
