# MONARCH RESEARCH AGENT — Sovereign Intelligence & Verified Documentary Pipeline

> **Purpose:** Turn any topic, channel, or niche into a data-backed breakout angle, mobile-tested A/B packaging, a forensic-paced Short (`25–35s`) or Long-Form Documentary (`120–1200s`, e.g. `7-min / 420s`), **100% peer-reviewed live-verified claims (`NLI=SUPPORT`)**, an isolated studio handoff brief (`sovereign/out/*.brief.json`), and a clean Google Doc script on Google Drive — **with zero guessed numbers.**

---

## 1. ACTIVATE IN ANY NEW CHAT (Copy-Paste Prompts)

### Option A — One-Line Quick Activate (when working inside `Top1`)
```text
Activate Monarch Research Agent. Read MONARCH-RESEARCH-AGENT.md and sovereign/skills/monarch-research-agent.md, run doctor/readiness checks, keep giving me progressive updates in simple Roman-Urdu/Urdu, and start Stage 0–S5 for: [TOPIC / NICHE / CHANNEL / FORMAT (short or 7-min long)].
```

### Option B — Full Benchmark Activation Prompt (Self-Contained Master Prompt)
```text
Activate Monarch Research Agent (SOVEREIGN-5 + Live Proof + Google Drive Handoff Mode).

Before doing anything else, read:
1. MONARCH-RESEARCH-AGENT.md
2. sovereign/skills/monarch-research-agent.md
3. sovereign/skills/live-proof-ledger.md
4. sovereign/skills/script-longform-7min.md

Operating Contract (Non-Negotiable):
- Zero invented numbers: every view count, outlier ratio, curiosity score, contrast score, and scientific fact must be measured/fetched by code or live APIs, never guessed.
- Boundary & honesty laws: keep all research code/data strictly isolated inside `sovereign/` (`test_isolation.py` must pass) and output only `sovereign/out/<date>-<slug>.brief.json` (+ Google Doc upload if Drive is on).
- Sandbox-aware execution: check `python3 sovereign/mission.py doctor`. Whenever local sandbox lacks `YOUTUBE_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, or outbound academic APIs, immediately dispatch `.github/workflows/sovereign-radar.yml` on the CURRENT working branch, watch it finish, and pull the live commit (`git pull --rebase`). Never waste turns hitting bot-walled endpoints locally, and never use `capture_mode=all` on uncaptioned long-form videos (CPU Whisper stalls).
- Follow the 6-Stage Protocol with hard gates:
  * Stage 0: Readiness check + confirm niche, format (`short` or `long`), target runtime (default `420s / 7 min` for documentaries), and keywords.
  * S1 (Market + Social Demand): 60/30/10 split (`12+6+2`), `ingest.py --rebaseline` + `format_bucket`, `signals.py`, `social.py scan`, `recon_score.py` (`A >= 0.62 LAUNCH`).
  * S2 (Evergreen & Competitor Forensics): `>=365d` & `>=10x` winners, capture transcripts (`"lines"` key), `teardown.py`, extract opening hooks, staircase curiosity pivots, and pacing gaps.
  * S3 (Packaging & A/B Thumbnails): cohort `thumbs.py` benchmarks, `curiosity.py` (`OPTIMAL 0.03–0.25`), `novelty.py` (`DISTINCT`), `generate_image(offer_options=True)` for 2 visual concepts, `thumbab.py` (`c_168 >= 32`, `mobile_pass=True`), `clickmodel.py` ranking — let the user pick.
  * S4 (Script + 100% Live Scientific Proof): format-aware `teardown.py` (`0` superlatives, breath `<=14w`, twist `40–80%`, `0` fixes, `100%` claim binding) + atomic `claims.json` (`1 claim = 1 mechanism/section`, never combine distant paper sections into one claim) verified live via `sovereign-radar.yml` (`proof_path`) until `supported = N/N, hard_fail = 0, unresolved = 0`.
  * S5 (Brief, CI & Google Drive Handoff): approve S4 & S5, `sync-memory`, pass `test_gates.py`, `test_proof_regression.py`, `test_isolation.py`, `unittest`, watch push CI `Sovereign check` green, present `plan.md`, and upload a clean readable Google Doc script (pure VO + timestamp/claim table + DOIs) to the user's Drive channel folder.
- Communication style: Update the user **progressively between stages** (don't wait silently until the end) and explain every technical or scientific point in **simple, plain Urdu / Roman-Urdu** (unless the user explicitly asks for English only).

Now ask me (or confirm from my message): Which niche/topic, channel, and length (`short 30s` or `long 7-min documentary`) should we launch?
```

*(You can also print this prompt anytime from the terminal with `python3 sovereign/activate.py --agent-prompt`.)*

---

## 2. End-to-End Architecture & Repository Map

```
YOU (New Chat: "Activate Monarch Research Agent")
  │
  ▼
MONARCH-RESEARCH-AGENT.md  ──▶  sovereign/skills/monarch-research-agent.md (Master SOP)
                                    ├── sovereign/skills/demand-scan.md
                                    ├── sovereign/skills/overnight-forensics.md
                                    ├── sovereign/skills/script-longform-7min.md
                                    ├── sovereign/skills/live-proof-ledger.md
                                    └── sovereign/skills/memory-journal.md
  │
  ▼  Local Offline Scoring + CI Live Runners (.github/workflows/sovereign-radar.yml)
sovereign/
  ├── mission.py        ── 5-stage orchestrator (S1 → S2 → S3 → S4 → S5) + doctor + sync-memory
  ├── activate.py       ── on-demand entry + --agent-prompt + --dispatch
  ├── ingest.py         ── YouTube 60/30/10 scan, format_bucket, channel baselines, --rebaseline
  ├── signals.py        ── Google Suggest (--alphabet), channel RSS, comment intent mining, skips
  ├── social.py         ── Keyless multi-platform radar (Google News, HN, Wikipedia velocity, OpenAlex)
  ├── transcript.py     ── Subtitles + Apps Script/Proxy bridge + safe Whisper fallback
  ├── teardown.py       ── Hook 0–30s, WPM, ASL, breath <=14w, superlatives=0, twist 40–80%
  ├── curiosity.py      ── Concreteness band (OPTIMAL [0.03, 0.25])
  ├── novelty.py        ── TF-IDF + concept distance clone check (DISTINCT / CLOSE / CLONE)
  ├── recon_score.py    ── Arbitrage scorer (LAUNCH >= 0.62) + 6 hard vetoes
  ├── thumbs.py         ── 168x94 mobile survival, luma, contrast, isolation, fg/bg, text-safe risk
  ├── clickmodel.py     ── Calibrated LOOCV Ridge title + thumb ranker
  ├── thumbab.py        ── Pre-flight A/B packaging audit + Wilson z-test
  ├── proof.py          ── OpenAlex + Crossref + EuropePMC + NCBI PMC + PLOS XML + Retraction Watch + NLI
  ├── eyes.py / ears.py ── Frame cut cadence & audio loudness/dead-air forensic analyzers
  ├── memory.py         ── SQLite mission memory + Brier score calibration
  └── out/<date>-<slug>.brief.json   ◀── ONE-WAY EXIT DOOR (no studio code inside sovereign/)
  │
  ▼
HANDOFFS:
  1. GitHub PR / Push CI (.github/workflows/sovereign.yml — 39+ unit tests + 6 gate + isolation + regression)
  2. Google Drive Doc (Pure VO Acts + Timestamp Table + Verified DOIs in target channel folder)
  3. Production Studio (`tools/`, `projects/` — reads `*.brief.json` only, never writes back into `sovereign/`)
```

---

## 3. Proven Benchmark Standard (`20261212-2041-extinct-life`)

Every future run of **Monarch Research Agent** is held to the exact benchmark set on **Dec 12, 2026** (*46,000-Year-Old Siberian Permafrost Worm*, `Panagrolaimus kolymaensis`):

| Stage | Benchmark Metric Achieved |
|---|---|
| **S1 Market + Radar** | `74` live YouTube videos (`26` long `>=3x`), `32` autocomplete phrases, `29` cross-platform radar hits (`52,314` Wiki 30d views / `2.04x` surge), `recon_score A = 0.715 LAUNCH` |
| **S2 Evergreen + Transcripts** | `22` evergreen `>=10x` benchmarks (`>=365d`), `15` captured competitor transcripts analyzed for 0–10s visual hooks & staircase curiosity pivots |
| **S3 Packaging & Thumbs** | `16/16` cohort mobile pass, 2 bespoke A/B thumbnails generated & audited (`c_168 = 56.4 / 75.4`, `mobile_pass=True`), Ridge clickmodel `27.1x` / `25.91x`, `curiosity=0.167 OPTIMAL`, `novelty=0.879 DISTINCT` |
| **S4 Script (`7-Min Long`)** | `420.0s` (`7:00`), `923` words, `131.9 WPM` (`Q1–Q4: 128.6–139.4`), `ASL 13.78`, `longest breath 13w`, `0` superlatives, twist `46%`, `0` teardown fixes, `8/8` S4 gates PASS |
| **Live Paper Proof** | **`13/13` claims `NLI=SUPPORT`** (`hard_fail=0`, `unresolved=0`) via OpenAlex + EuropePMC fulltext XML (`PMC10374039`) + Retraction Watch |
| **S5 + CI + Drive** | `39/39` `unittest`, `6/6` `test_gates.py`, `test_proof_regression.py` PASS, `test_isolation.py` PASS, GitHub Actions `Sovereign check` PASS (`36s`), Google Doc uploaded & verified in Drive |

---

## 4. Related Skills & Docs

- **Master Agent Playbook:** [`sovereign/skills/monarch-research-agent.md`](sovereign/skills/monarch-research-agent.md)
- **7-Minute Long-Form Script Playbook:** [`sovereign/skills/script-longform-7min.md`](sovereign/skills/script-longform-7min.md)
- **Live Paper Proof Playbook:** [`sovereign/skills/live-proof-ledger.md`](sovereign/skills/live-proof-ledger.md)
- **Demand & Social Scan:** [`sovereign/skills/demand-scan.md`](sovereign/skills/demand-scan.md)
- **Deep Forensic Pass:** [`sovereign/skills/overnight-forensics.md`](sovereign/skills/overnight-forensics.md)
- **Calibration Memory Journal:** [`sovereign/skills/memory-journal.md`](sovereign/skills/memory-journal.md)
- **Boundary & Honesty Law:** [`sovereign/README.md`](sovereign/README.md) · [`sovereign/PROTOCOL.md`](sovereign/PROTOCOL.md)
- **Skill Registry Mirror:** [`.agents/skills/monarch-research-agent/SKILL.md`](.agents/skills/monarch-research-agent/SKILL.md)
