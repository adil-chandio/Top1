# SOVEREIGN-5 — a separate space

**SOVEREIGN-5** = the workflow: market research → winner forensics → idea and
thumbnail → script → one brief. `python3 sovereign/mission.py run`.

**Status:** isolated. Nothing here touches the production studio.

This folder is its own world: research, psychology and packaging decisions. It has no imports from, no writes into, and no knowledge of `tools/monarch-v6-imax-sdk/`, `tools/director-producer-os/`, or any render pipeline. The studio can be deleted tomorrow and SOVEREIGN keeps working.

---

## 1. The boundary law

| Rule | Enforcement |
|---|---|
| No `import` / `require` from studio code | `tests/test_isolation.py` fails the build |
| No path string pointing into `tools/` | same test |
| No writes outside `sovereign/` | same test + code review |
| Studio never writes into `sovereign/` | one-way door, see §3 |
| No shared config, no shared state, no shared secrets | separate workflow, separate data |

A test that cannot fail a build is not a boundary. Run it:

```bash
python3 sovereign/tests/test_isolation.py      # exit 0 = isolated
```

---

## 2. What is in here

```
sovereign/
  mission.py                   the five-stage protocol — one command, then it stops
  activate.py                  single-pass pull, stop after the brief
  ingest.py                    live YouTube Data API pull, every number dated and sourced
  proof.py                     claim -> DOI -> retraction status (OpenAlex/Crossref)
  novelty.py                   clone distance without a model (idea + format axes)
  signals.py                   free signals: channel RSS, real demand, crowd skips
  fetch.py                     transcripts + thumbnails via yt-dlp (no key, no quota)
  llm.py                       reasoning layer probe (GitHub Models), off unless alive
  judge.py                     adversarial tests; a constant that fails it does not ship
  teardown.py                  forensic reverse-engineering of any transcript
  curiosity.py                 the curiosity optimum (information-density band)
  recon_score.py               arbitrage scorer — stdlib only
  DESIGN.md · DESIGN-V2.md     the models
  REVERSE-ENGINEERING.md       the six-step practical loop
  missions/                    one file per activation, who asked for what and when
  data/                        live pulls + the calibration set
  out/                         briefs — the only exit from this folder
  tests/test_isolation.py      the boundary test
```

**Use it:**

```bash
# 1. ACTIVATE a mission (this is the only way it ever starts)
python3 sovereign/activate.py --niche extinct-life \
    --keywords "frozen animal found,ice age animal" \
    --question "what was the last thing this animal ate" --format short

# 2. same thing, but let the CI runner pull the live market
python3 sovereign/activate.py --niche extinct-life --keywords "frozen animal found" --dispatch

# 3. score a slate by hand
python3 sovereign/recon_score.py sovereign/data/candidates.sample.json --explain
python3 sovereign/recon_score.py sovereign/data/candidates.sample.json --json

# 4. tear down any video's transcript
python3 sovereign/teardown.py sovereign/data/example-teardown-wolf.json

# 5. check copy against the curiosity optimum
python3 sovereign/curiosity.py "THEY FOUND THIS IN THE MUD"

# 6. NOVELTY — how close is this idea to something that exists
python3 sovereign/novelty.py --corpus corpus.json --candidates slate.json
python3 sovereign/novelty.py --corpus corpus.json --text "one idea"

# 7. FREE SIGNALS — no key, no quota
python3 sovereign/signals.py rss --channel UCxxxx UCyyyy
python3 sovereign/signals.py suggest --seed "mummified animal" --alphabet
python3 sovereign/signals.py skips --video VIDEOID

# 8. PROOF — verify every claim against the literature + retraction watch
python3 sovereign/proof.py claims.json                 # live
python3 sovereign/proof.py claims.json --offline       # cache only, never guesses
python3 sovereign/proof.py --template > claims.json
```

Exit `0` = at least one candidate cleared every gate. Exit `1` = nothing worth making this cycle. **An empty slate is a real answer.**

---

## 2.5 How it starts — and how it stops

**There is no cron.** The daily schedule was removed on 1 Dec 2026 at the owner's instruction and will not be re-added.

```
nothing happens
      │
      ▼  owner runs activate.py  (or dispatches the workflow by hand)
 mission recorded → local instruments → live pull (CI) → gap analysis → brief
      │
      ▼
 stops. no background process, no scheduled follow-up, no autonomous run.
```

The rule behind it: an agent that works on a timer produces work nobody asked for, and a research agent that runs unattended starts optimising for its own activity instead of the owner's decision.

`activate.py` exits **1** if it has no live data — it says so rather than guessing, because a slate built on invented numbers is worse than no slate.

---

## 2.6 The five-stage protocol — one command, four stops

```
$ python3 sovereign/mission.py start --niche extinct-life --channel monarch-cam \
      --keywords "frozen animal found,ice age animal,mummified animal" \
      --adjacent "deep sea creatures,cave discoveries,ancient dna" \
      --overall  "most viewed this month,biggest science channels"

S1 market scan      60% our niche · 30% adjacent · 10% overall   [runs]  STOP
S2 evergreen boom   old videos that beat the algorithm                   STOP
S3 thumbnail+idea   packaging only, every tier, every age                STOP
S4 script           first 30 s + twist mechanics                         STOP
S5 compose          one plan: idea, title, thumbnail, script             done
```

After every stage it prints `permission: mission.py approve` and exits. `approve`
on a blocked stage is refused, because the next stage would be building on
nothing. Nothing advances without a human word.

The 60/30/10 split is enforced in the manifest: exactly 12 + 6 + 2 = 20 queries
per stage, not a vague intention.

---

## 3. The one-way door

SOVEREIGN's only output that leaves this folder is a **brief file**:

```
sovereign/out/<date>-<slug>.brief.json
```

It contains: the idea, the format, the question, the trigger scores, the gates passed, the sources, and the claim-confidence figure. It contains **no camera, no shot list, no palette, no scene code**.

Production may read that file. Production may ignore it. Production never writes back into `sovereign/`, and SOVEREIGN never assumes a film was made.

```
SOVEREIGN  ──brief──▶  (studio, separate repo area)
    ▲                        │
    └────── nothing ◀─────────┘
```

That is deliberate: the moment a research agent starts optimising for what the renderer finds convenient, it stops finding the awkward ideas that actually travel.

---

## 4. What this division is for

Not to make videos. To find, before anyone else, the **format gap** where a proven idea has not yet been told in a new visual language — and to put five ranked choices in front of the owner once a week.

One line: **proven idea × new format ÷ clone risk = arbitrage.**

Full model: [`DESIGN.md`](DESIGN.md).

---

## 5. Honesty rules

1. Every number is fetched, or `null`. Nothing is estimated to look impressive.
2. A trend claim needs a date and a source or it does not enter the slate.
3. Safety vetoes are absolute: `disgust_bait`, `pest_filth`, `fake_found_footage`, `gore`, `shock_for_shock`.
4. If the radar finds nothing, the slate says **"no gap this cycle"**. Padding a slate costs a channel its trust.
