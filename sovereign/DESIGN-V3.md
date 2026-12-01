# SOVEREIGN v3 — the five layers that are still missing

Date: 1 Dec 2026. Honest inventory first, then the additions. Nothing here is a
restatement of v2; the v2 items are referenced as "built" or "specified".

---

## 0. What we have, and what is still blind

| Have | Blind spot it leaves |
|---|---|
| `recon_score.py` — arbitrage + 6 gates | scores inputs a human typed |
| `teardown.py` — transcript forensics | **reads words, not pictures** |
| `curiosity.py` — density band | judges copy, not whether the claim is *true* |
| `activate.py` + `ingest.py` — on-demand live pull | pulls numbers, not evidence |
| `memory.py` — Brier + reliability | empty until outcomes exist |

Four real holes remain:

1. **Proof.** A science channel's only durable moat is that its claims are true and traceable. Nothing in this system checks a claim against the literature or notices a retraction.
2. **Eyes.** We read transcripts. A competitor's retention device is mostly *visual* — cut rhythm, text pops, scale changes. Words alone see maybe a third of the grammar.
3. **Generation.** We can *score* ideas. We cannot *produce* new ones. The slate is still assembled by hand.
4. **Self-test.** Nothing measures whether SOVEREIGN is good, only whether it is internally consistent.

The five additions below close those holes and turn the folder into something that compounds.

---

## 1. PROOF — claim verification and retraction watch

**The problem.** "100% of claims sourced" is currently a promise a human keeps. A promise is not a gate.

**The mechanism.** Every claim in a script carries: a DOI or PMID, the exact sentence it supports, the date checked, and a retraction status. Three free APIs make this automatic:

| Source | What it gives | Access |
|---|---|---|
| **OpenAlex** (pyalex 435★ MIT, pushed 2026-10-05) | 250M+ works, citation graph, retraction flag, no key | free |
| **Crossref** (crossrefapi 347★ BSD-2, 2026-11-17) | DOI metadata, `update-to` relations (the retraction link) | free |
| **Semantic Scholar** (semanticscholar 484★ MIT) | abstracts, TLDRs, citation context | free, rate-limited |

**What we build:** `proof.py`

```
claim  ->  candidate DOIs  ->  best match by title+year  ->  verdict
verdict ∈ {supported, partially_supported, contradicted, retracted, not_found}
```

Rules that make it a gate rather than a decoration:

- `retracted` → **hard fail**, the line cannot ship, no exceptions.
- `not_found` → the line must be reworded as `hypothesis` or cut.
- A claim older than 5 years with a `contradicted` verdict from a newer paper of higher evidence tier → flagged for re-check before re-use.
- Every published script stores its proof table; the description's source line is generated from it, not typed.

**Why this is the moat:** every competitor in the science-explainer space cites a paper sometimes. Almost none can prove the claim is still true at the time of publishing. That is a defensible position no amount of editing polish replicates.

**Failure mode to guard:** the API says "not found" because the title differs slightly. Mitigation — search by DOI first, then title normalisation, then author+year; below a match threshold the verdict is `unknown`, never `contradicted`. Never let a matcher's mistake kill a true claim.

---

## 2. EYES — watching the video, not reading about it

**The problem.** `teardown.py` sees text. Format DNA is in the pixels.

**Tools (verified):**

| Repo | ★ | Licence | Pushed | Use |
|---|---:|---|---|---|
| `OpenGVLab/InternVL` | 10,173 | MIT | 2025-09-22 | image/video understanding, strong at text-in-image |
| `DAMO-NLP-SG/VideoLLaMA3` | 1,193 | Apache-2.0 | 2025-08-14 | temporal reasoning over clips |
| `Breakthrough/PySceneDetect` | 5,714 | BSD-3 | 2026-11-30 | cut boundaries (cheap, exact) |
| `mlfoundations/open_clip` | 14,299 | — | 2026-11-30 | palette/composition embeddings |

**What we build:** `eyes.py`, run on CI with GPU (never in this sandbox):

```
clip  ->  scene cuts (PySceneDetect)         -> shot length distribution
      ->  sampled frames -> InternVL         -> what is on screen, what text
      ->  CLIP embeddings                    -> palette + composition vector
      ->  merge                              -> format DNA vector
```

Output per video: `cuts_per_min`, `median_shot_s`, `text_on_screen_wpm`, `subject_scale`, `palette_luma`, `accent_hue`, `beat_map` (where the visual state changes).

**Why it matters:** the beat map is the retention skeleton. Two videos with the same transcript and different beat maps are different videos, and only one of them travels.

---

## 3. MIND — generating ideas instead of scoring them

**The problem.** A scorer needs a list. Where does a *new* list come from? Today: me, thinking. That is the least reliable component in the whole system.

**The mechanism (this is the interesting part).** Novelty that works is not random. It is **two things that are each true, that nobody has put next to each other, connected by a real relation.**

```
entities:    wolf pup · permafrost · salmon · isotope · den collapse · Tr'ondek Hwech'in
relations:   ate · preserved-in · dated-by · caused-by · named-by
```

Graph over entities + relations (built from OpenAlex concepts, Wikidata relations, and our own claim ledgers). Then enumerate candidate pairs scored by:

```
score = relation_strength × semantic_distance × demand_proximity
        (is the link real?)   (is it unexpected?)   (does someone want it?)
```

- `relation_strength` — the edge exists in the graph, with a citation.
- `semantic_distance` — embedding distance between the two entities (sentence-transformers, built next phase).
- `demand_proximity` — distance from the proven-idea cluster (so it is not cold-start).

**The output is not a title. It is a sentence:** *"the animal ate salmon — which tells us the ice-age Yukon had a working river, and nobody has made a video about the river."* That is an idea a viewer has never been offered, built entirely from published facts.

Implementation: `networkx` 17,438★ for the graph, `sentence-transformers` 19,321★ for distance, our `curiosity.py` to shape the copy. Generation is combinatorial, not generative — every candidate is anchored in a sourced relation, so it cannot hallucinate a fact.

---

## 4. MEMORY — built

`sovereign/memory.py` (sqlite, stdlib). Records each mission with the probability we claimed, then the outcome, then scores itself:

```
Brier score        mean((p - hit)^2)     verified: 0.065 on a known pair
reliability curve  "said 62%, hit 100%"  (n=1 — a hint, not a verdict)
hit definition     views_7d >= 3x channel baseline, fixed in code so it cannot
                   be redefined after the fact
```

This is the difference between a confident agent and a calibrated one. It is also the only honest path to L4.

---

## 5. JUDGE — testing the agent itself

**The problem.** An agent that grades its own homework always passes.

**The mechanism.** A golden set + adversarial set, both versioned in the repo:

| Set | Content | What it proves |
|---|---|---|
| **Golden 30** | 15 known breakouts, 15 known dead ends (with dates and sources) | does the scorer rank breakouts higher? |
| **Veto set** | bait, fake footage, retracted claims | does it kill them every single time? |
| **Null set** | candidates with missing fields | does it refuse rather than guess? |
| **Copy set** | 10 near-duplicates of a known hit | does clone distance catch them? |

Metrics: precision@5 of the golden set, 100% required on the veto set, 100% refusal on the null set.

Tooling: `UKGovernmentBEIS/inspect_ai` 3,385★ MIT (2026-12-01) for the harness, or plain pytest if the sets are small. `promptfoo/promptfoo` 27,888★ MIT if prompt variants need comparing.

**Rule:** the agent may not ship a new scoring constant unless the golden set still passes. That is what stops slow drift into vibes.

---

## 6. The compounding loop

```
        ┌──────────── PROOF (is it true?) ────────────┐
        │                                             │
  MIND (generate) → SLATE (rank) → BRIEF → film        │
        ▲               ▲                            │
        │               │                            │
   MEMORY (Brier)   JUDGE (golden set)  ←──── EYES (format DNA)
        ▲
        └────────── outcomes from published videos
```

Each revolution makes the next one cheaper: the golden set grows, the calibration tightens, the format vectors accumulate, the proof table is reused.

---

## 7. Roadmap, in dependency order

| # | Build | Effort | Needs | Why here |
|---|---|---|---|---|
| 1 | `proof.py` + claim ledger schema | 1.5 days | nothing but HTTP | highest moat, no GPU, works offline-first with cached JSON |
| 2 | `novelty.py` (embeddings) | 1 day | corpus from `ingest.py` | unlocks MIND's distance term |
| 3 | `mind.py` (graph + pair scoring) | 2 days | 1 + 2 | the generator |
| 4 | `judge.py` + golden 30 | 1 day | `recon_score.py` | locks the scoring constants |
| 5 | `eyes.py` (PySceneDetect + InternVL) | 3 days | GPU runner | completes format DNA |
| 6 | outcome capture (24 h / 72 h / 7 d) | half day | API + owner's video IDs | fills MEMORY |

Order is deliberate: proof first because it needs no model at all and gives the channel something no competitor has; eyes last because it is the most expensive and the least differentiating until the golden set exists.

---

## 8. Honest limits

- **No LLM key inside this environment.** MIND's sentence generation step needs either an API key or a local model on CI. The *combinatorics* run fine without a model; the prose does not.
- **Video models need a GPU runner.** `InternVL` / `VideoLLaMA3` will not run on a 2-core sandbox. That is a cost decision, not a code decision.
- **Retraction coverage is imperfect.** Crossref's retraction relations are good but not complete; the Retraction Watch-derived data has gaps. A `supported` verdict means "no retraction found as of the check date", and the date must be printed.
- **Calibration needs ~10 outcomes minimum**, realistically 30. Until then every probability is a prior, and `memory.py` says so out loud.

---

## 9. Sources (read 1 Dec 2026)

GitHub API: `OpenGVLab/InternVL` 10,173★ MIT · `DAMO-NLP-SG/VideoLLaMA3` 1,193★ Apache-2.0 · `duckdb/duckdb` 43,541★ MIT · `networkx/networkx` 17,438★ · `UKGovernmentBEIS/inspect_ai` 3,385★ MIT · `promptfoo/promptfoo` 27,888★ MIT · `J535D165/pyalex` 435★ MIT · `fabiobatalha/crossrefapi` 347★ BSD-2 · `danielnsilva/semanticscholar` 484★ MIT · `mlfoundations/open_clip` 14,299★ · `huggingface/sentence-transformers` 19,321★ Apache-2.0.
