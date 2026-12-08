# Tabhai upgrade 2 — god-v2 pass · microscope edition

Date: 1 Dec 2026 · Scope: every layer — research (SOVEREIGN-5 S1–S5) → production (S0–S7) → compute → agent skills.
Method: **live GitHub API reads on 2026-12-01** (stars, licence, last push — not from memory), web research graded **A/B/C** exactly as the 25 Nov pass did. New this pass: page-level reads of the two flagship skill repos, and vendor pricing cross-checked against an independent third source where one exists.

**Rule unchanged:** volume-factory repos are wiring references only. Monarch sells original 3D + verified claims. Anything that turns us into a content farm is a reject, no matter the stars.

---

## 0. What this pass adds over 25 Nov

The 25 Nov pass inventoried *models and libraries* (whisper, F5-TTS, ComfyUI, crewAI…). This pass adds the five layers that were missing:

1. **Cross-platform eyes** — Twitter/Reddit/TikTok/Polymarket reading with zero API fees (the thing we honestly said we could not do last pass).
2. **Agent skills** — installable skill packs (the ecosystem exploded in Q4 2026; two repos alone carry 400k+ stars).
3. **Truth 2.0** — the Retraction Watch database is now **open data via Crossref**, and OpenAlex changed its access model (⚠️ this breaks `sovereign/proof.py` live mode — see §3).
4. **Packaging ML** — the exact recipe to train a thumbnail scorer on *our own cohort* (CLIP embeddings + gradient boosting, labelled with outlier-normalised views).
5. **Compute** — real GPU minutes for GitHub Actions at AWS-spot prices, which ends the SwiftShader 2-vCPU render era.

---

## 1. Eyes — intelligence + scraping layer (SOVEREIGN-5 upgrades)

| Repo | ★ (API, 1 Dec) | Licence | Last push | What it gives us | Verdict |
|---|---:|---|---|---|---|
| `Panniantong/Agent-Reach` | 116,385 | MIT | 2026-11-24 | **One CLI: read & search Twitter, Reddit, YouTube, GitHub, Bilibili, XiaoHongShu — zero API fees.** The social-listening gap from the 25 Nov pass, closed | **ADOPT** — feeds S1 market scan + S2 evergreen |
| `mvanhorn/last30days-skill` | 78,669 | MIT | 2026-12-01 | Agent skill: research any topic across Reddit, X, YouTube, HN, Polymarket + web → grounded synthesis | **ADOPT** — the demand-signal brain |
| `darkzOGx/youtube-automation-agent` | 5,464 | MIT | 2026-11-29 | End-to-end channel agent with **Outlier Radar (2.5×–10× above channel median)** + evidence-labelled plans + approval gates | **STEAL THE PATTERN** (radar math + approval gate), reject the factory |
| `LucasOliveira09/yt-intelligence-mcp` | 0 | MIT | 2026-11-06 | MCP server: zero-quota yt-dlp competitor scrape, sample-median outlier math, FFmpeg+OCR on-screen text, OAuth channel analytics | **STEAL THE MATH** — tiny repo, textbook method (baseline = median of last 20 uploads) |
| `jobtanut/Outlier-Lab` | 0 | MIT | 2026-11-10 | Size-aware pass bars (3× for 300k+ subs, 5× for 100k+, 10× below), views/hour sorting, "channels your viewers also watch" (Reporting API) | **STEAL THE BARS** — grades our outlier thresholds honestly |
| `codelasak/openoutlier` | 1 | MIT | 2026-11-24 | Cross-platform outlier extension (IG Reels, TikTok, YT, Reddit) + local MCP + **"most replayed" heatmap mining** | **ADOPT the method** (esp. most-replayed = free retention forensics) |
| `egbertbouman/youtube-comment-downloader` | 1,280 | MIT | 2026-10-15 | Comment threads as JSONL, no API quota | **ADOPT** — S1 "what the crowd asks" instrument |
| `dermasmid/scrapetube` | 530 | MIT | 2025-09-16 | Channel/playlist/search listing without key | adopt (secondary) |
| `xenova/chat-downloader` | 1,196 | MIT | 2025-11-05 | Livestream chat replay → crowd skips live | adopt (niche) |
| `tombulled/innertube` | 518 | MIT | 2025-07-01 | Python InnerTube client (YouTube private API) | watch — fallback if yt-dlp is blocked |
| `vsmutok/ytscrape` | 65 | MIT | 2026-11-24 | Keyless search + video/channel/playlist parse | watch |
| `mattwright324/youtube-comment-suite` | 323 | MIT | 2026-08-30 | Bulk comment archiving across channels (Java desktop) | watch (Java, but the batch model is right) |

**Forensic notes:**
- yt-dlp `--write-comments --extractor-args "youtube:comment_sort=top;max_comments=N"` is now a documented pattern (Scrapfly scraper survey, Aug 2026 tests — grade B). One tool, comments included, with a cap. That plus `youtube-comment-downloader` covers the whole comment layer for **$0**.
- The outlier formula wars are over — everything converges on **views ÷ channel median over a pre-publish window** (180-day window in Outlier-Lab; last-20-uploads median in yt-intelligence-mcp). `sovereign/recon_score.py` should compare against both and report which baseline was used.
- **Polymarket + HN in last30days-skill** is the chaos edge nobody in our niche is reading: prediction-market odds on extinction/science topics + HN technical audience = early signal before it hits YouTube search.

---

## 2. The skills arsenal (the thing you asked for — "skills jo tabhai level par le jayein")

| Repo | ★ | Licence | What it is |
|---|---:|---|---|
| `affaan-m/ECC` | 314,166 | MIT | Agent harness optimisation system — **skills, instincts, memory, security**, research-first dev |
| `obra/superpowers` | 331,372 | MIT | Agentic skills framework + software-dev methodology |
| `anthropics/skills` | 203,067 | (public) | The official Agent Skills reference format (SKILL.md) — the same format as our `tools/director-producer-os/SKILL.md` |
| `VoltAgent/awesome-agent-skills` | 37,693 | MIT | **1,000+ curated agent skills** from official dev teams + community |
| `alirezarezvani/claude-skills` | 30,749 | MIT | 410 skills + 120+ agents + custom commands + reference packs |
| `wanshuiyin/Auto-claude-code-research-in-sleep` (ARIS) | 20,249 | MIT | **Markdown-only autonomous research skills** — cross-model debate, runs unattended ("research in sleep") |
| `bytedance/deer-flow` | 86,038 | MIT | Long-horizon SuperAgent harness: research → code → create, sandboxed |

**Adoption recipe (sovereignty-safe):** skills are markdown + scripts — they do not violate our boundary law as long as (a) they live in `sovereign/skills/` or `tools/director-producer-os/references/`, (b) they never import studio code into sovereign, and (c) every number they produce passes our "fetched or null" honesty rule. Start with three:

1. **`last30days`** pattern → `sovereign/skills/demand-scan.md` (S1 instrument, dispatch-time only)
2. **ARIS pattern** → `sovereign/skills/overnight-forensics.md` (the "10x think in sleep" loop you asked for — runs in CI, writes only into `sovereign/missions/`)
3. **ECC memory/instincts pattern** → upgrade `sovereign/memory.py` from Brier-only to a real calibration journal

---

## 3. Truth 2.0 — the proof layer got both stronger and more dangerous

| Finding | Grade | Consequence |
|---|---|---|
| **Retraction Watch database is now open data, hosted by Crossref** (`gitlab.com/crossref/retraction-watch-data`) | B | `sovereign/proof.py` can hold a **local full retraction dump** — offline checks become complete, not cache-lucky |
| ⚠️ **OpenAlex API keys are now REQUIRED (since 13 Feb 2026); free tier is small and search costs ~10× a record lookup** (CiteGuard README) | B | **`proof.py` live mode will degrade without `SOVEREIGN_OPENALEX_KEY`.** Fix: resolve to IDs first, look up by ID; bulk via the free monthly snapshot. This is the one item on this page that can *break* something we already run |
| `wedo911/citeguard` / `Anandharajan/citeguard` (5★/1★) — MCP: per-reference status: retracted / corrected / expression-of-concern / hijacked-journal, with evidence links; sources disagree → surfaces the conflict | B (method) | Steal the **nuanced status model** (not a boolean) and the "source conflict is data" rule for `proof.py` v2 |
| CRAN package **`retraction`** (GPL-3) — DOI→fuzzy-title matching, offline `retraction_sync()`, freshness reporting, `retraction_watch_diff()` | B | The **watch-diff pattern**: a claim cleared last month can rot. `proof.py` should re-flag claims newly hit since our saved baseline |
| `Future-House/paper-qa` (9,721★, Apache-2.0) | A (API) | Scientific RAG with citations — the S1 "claim → paper" deep-verify engine |
| `stanford-oval/storm` (31,987★, MIT) | A (API) | Full-length researched reports with citations — the right shape for S2 evergreen dossiers |

---

## 4. Packaging science 2.0 — train our own click model

The25 Nov pass measured thumbnails. This pass found the recipe to **predict** them:

- **The method** (`Cengineer00/thumbnail-scorer`, MIT — small but the recipe is textbook): label = `log(views ÷ channel-average-views)` → CLIP (ResNet50) image embeddings → LightGBM regressor. We already have the cohort (`data/thumbs/` + ingest files) and the outlier column. **Train on our own niche — not on generic CTR data.**
- `nooutis/YouTubePredictor` (MIT): title + thumbnail + static features → predicted views/likes. Same idea, adds the title modality.
- `reczoo/FuxiCTR`: the academic CTR-prediction zoo — reference only; too heavy for our stack.
- **YouTube Test & Compare truth** (grade B, multiple agreeing sources): up to **3 variants**, winner picked on **watch-time share — not CTR**, tests run hours–2 weeks. Sequential thumbnail-swapping is statistically invalid (day-of-week + trend confounds) — the A/B blogs all agree on this.
- SaaS pattern (ThumbnailTest.com, $75–99/mo, grade C): rotate thumbnails on a schedule, collect CTR per variant. **DIY via YouTube Data API `thumbnails.set` + `videos.list` polling costs $0** and fits our autonomy doctrine. Build `sovereign/thumbs.py ab` + a dispatch workflow — the missing loop between S4 and S7.

**What our ML layer must NOT become:** a generic CTR maximiser. Gate outputs through our own curiosity band (`curiosity.py`) and safety vetoes before anything reaches a title/thumbnail decision.

---

## 5. Production tabhai layer (Monarch side)

| Repo | ★ | Licence | What it gives the studio |
|---|---:|---|---|
| `m-bain/whisperX` | 26,332 | BSD-2 | **Word-level timestamps + diarization** → replaces/augments `word_aligner_v10.py` for syllable-locked kinetic typography; also the free caption route |
| `zhouxiaoka/autoclip` | 19,984 | MIT | Open-source OpusClip: long video → clips + MCP. Pattern source for "long V6 → shorts/teasers" |
| `nexu-io/openmotion` | 18,057 | Apache-2.0 | **Reference video → editable motion graphics.** Motion-capture from any reference — direct input to our character choreography |
| `Huanshere/VideoLingo` | 19,450 | Apache-2.0 | Netflix-grade subtitle cutting + translation + dubbing — the multi-language expansion engine |
| `jianchang512/pyvideotrans` | 19,912 | GPL-3.0 | Video translate + dub + burn-in (GPL — vendor carefully or reimplement) |
| `ahujasid/mcp-for-blender` | 36,595 | GPL-3.0 | **LLM controls Blender via MCP** — sculpt/scene commands from the agent; GPL, use as *driver* not vendored code |
| `remotion-dev/remotion` | 76,989 | (custom) | Programmatic React video — the right tool for data-overlay inserts and end-cards, not for hero 3D |
| `pmndrs/postprocessing` | 3,010 | Zlib | Three.js post-FX reference (our SDK already has its own; steal ideas only) |
| `openclaw-easy/ViralMint` | 222 | AGPL-3.0 | Local-first AI video editor, clip longs (AGPL — pattern only) |

**Open video-gen update (grade B — vendor + independent reviews agree):** the 25 Nov inventory is now behind. **LTX-2.5** (native synced audio, 4K@50fps, free under $10M revenue) and **HunyuanVideo 1.5** (FP8, 14 GB VRAM, cinematic motion) are the new open frontier; Wan 2.2 (Apache-2.0) remains the safe-licence pick. Role in Monarch stays the same: **restricted B-roll/reconstruction inserts only** — hero footage is our own 3D, every AI frame disclosed.

---

## 6. Voice + ASMR foley

| Repo | ★ | Licence | Note |
|---|---:|---|---|
| `RVC-Project/Retrieval-based-Voice-Conversion-WebUI` | 39,414 | MIT | Already our Kaggle training path — confirmed still the standard |
| `fishaudio/fish-speech` | 33,953 | — | SOTA open TTS, alternative to F5/chatterbox for emotional reads |
| `index-tts/index-tts` | 25,366 | — | Industrial zero-shot TTS — controllable prosody for the 1.0s micro-dopamine clock |
| `HamSanders/soundbox` | 279 | — | **Local ElevenLabs+Suno alternative: AI sound effects + music** — free foley beds for ASMR layer |
| `EmilianPostolache/stable-audio-controlnet` (258★) / `yukara-ikemiya/friendly-stable-audio-tools` (218★, MIT) | | | Stable Audio Open generation + ControlNet conditioning — bespoke foley per shot |
| `SparkAudio/Spark-TTS` | 10,976 | Apache-2.0 | ⚠️ stale (last push Apr 2025) — do not adopt |

---

## 7. Compute — the end of the SwiftShader era

| Option | GPU | Price/min | Grade |
|---|---|---:|---|
| GitHub GPU larger runner | 1× T4 16 GB | **$0.052** (Team/Enterprise Cloud) | B |
| **RunsOn** (`runs-on/runs-on`, 1,435★, MIT) — ephemeral EC2 in *our* AWS account | T4 spot **$0.0048** → A10/L4/L40S/A100/H100 available | B (vendor page + independent devtoollab review agree on the model; devtoollab notes some version-history oddities — do the 15-day trial before committing) |
| 2-vCPU SwiftShader runner (current) | none | free but **0.6 fps-class render loops** | — |

- RunsOn is **free for non-commercial / educational / OSS use** (flat license otherwise ~$350/yr starter) — one CloudFormation stack, `runs-on:` label unchanged.
- What it unlocks for us: a 9,008-frame V6 master at real GPU speed, whisperX/CLIP/LightGBM training in CI, and thumbnail-model training overnight ("research in sleep" on GPU). **This single change probably buys more tabhai than every other row on this page combined.**

---

## 8. Orchestration / memory / evals (context, lighter touch)

`langgraph` (45,661★ MIT) · `smolagents` (30,613★ Apache-2.0) · `OpenHands` (94,678★ MIT) · `mem0` (69,859★) · `letta` (25,611★) · `langfuse` (38,060★) · `promptfoo` (27,894★) · `deepeval` (19,802★) · `n8n` (212,721★) · `dify` (162,224★) · `huginn` (50,683★ MIT, the 13-year-old watcher grandpa — still the cleanest "monitor and act" daemon). Our doctrine stays: **mission.py approval gates are the orchestration.** These are instruments, not bosses. Huginn/mem0 patterns are the two worth stealing first (watchers + calibration journal).

---

## 9. Verdict stack — what we do, in order

**This week (cheap, huge leverage):**
1. ✅ DONE (1 Dec 2026): `proof.py` hardened — `SOVEREIGN_OPENALEX_KEY` support + auth diagnostics + ID-first note + `--retraction-dump` local Retraction Watch matching (`sovereign/data/proof-fixtures/retraction_watch_sample.csv` is the test fixture). Both workflows now pass the key secret.
2. ✅ DONE (1 Dec 2026): **Agent-Reach wired in as `sovereign/social.py`** — installed from PyPI, both keyless channels verified live (`rss.feed` proven end-to-end against a GitHub Atom feed; `youtube.info`/`youtube.transcript` via yt-dlp 2026.11.23). `sovereign-radar.yml` grew a 5th signals mode `social`. The last30days pattern is codified in `sovereign/skills/demand-scan.md`.
3. GPU runner trial (RunsOn or GitHub GPU) with one `render-v6-imax` job — measure the speed delta before buying anything. Setup is written down in `projects/_shared/GPU-RUNNER-RUNBOOK.md` (needs the owner's AWS/trial step).

**This month (build, don't buy):**
4. ✅ DONE (1 Dec 2026): `sovereign/thumbab.py` — DIY Test & Compare: `plan` / `report` (watch-time-share winner rule, ≥5pp margin, ≥1000 impressions, CTR secondary) / `rotate` (OAuth `thumbnails.set`, refuses to run without a token). Demo fixture `sovereign/data/thumbab-demo.json` proves the decision rule.
5. ✅ DONE v0 (1 Dec 2026): `sovereign/clickmodel.py` — cohort ridge click model (12 features, label log2-outlier) trained on the 8-thumb cohort: LOOCV r=0.277 (n=8 — descriptive, honestly labelled). CLIP+LightGBM stays the CI/Kaggle v2. Every score carries the curiosity/veto gate reminder.
6. ✅ DONE (1 Dec 2026): `sovereign/skills/` — `demand-scan.md`, `overnight-forensics.md` (dispatch-gated, no-cron law intact), `memory-journal.md` (real `memory.py record/outcome/calibrate` interface), plus README with the three laws.
7. ✅ SCRIPT DONE (1 Dec 2026): `tools/research-agent/whisperx_align.py` — audio → `word_aligner_v10`-schema rows + `--qc` read-aloud accuracy gate (≥0.97). First real alignment run needs whisperx installed (GPU in CI).

**Keep watching (do not adopt yet):** video-gen inserts (LTX-2.5 / HunyuanVideo 1.5) behind the disclosure doctrine; innerTube fallbacks; soundbox for foley beds; deer-flow/OpenHands as possible S2 dossier engines.

**Rejected as models, kept as plumbing:** every faceless-volume factory (unchanged verdict from 25 Nov — YouTube's inauthentic-content enforcement eats them), Spark-TTS (stale), FuxiCTR (overkill), paid thumbnail A/B SaaS (we can DIY for $0).

---

## 10. Honesty notes

- Star counts, licences and push dates in the tables are **live GitHub API reads, 2026-12-01**, unless marked otherwise. Web findings carry letter grades; vendor pricing pages (RunsOn, ThumbnailTest, ltx.io) are grade C at the claim level and B where an independent source corroborates.
- The tiny repos (yt-intelligence-mcp 0★, Outlier-Lab 0★, openoutlier 1★) are **method steals, not dependency installs** — unproven code, proven maths.
- Not reachable from this sandbox and therefore not tested hands-on: Twitter/Reddit/TikTok live scrapes (Agent-Reach et al.), RunsOn trial, GPU benchmarks. Everything about them above is read from their published material and cross-checks, and says so.
- One conflict reported as-is: a Sep 2026 review describes the RunsOn repo as months old with 51★; the API today says 1,435★ and active. Either way the *pricing model* (AWS spot at cost + flat license) is consistent across sources.

**One line:** 25 Nov gave the studio engines. This pass gives it **eyes (Agent-Reach/last30days), a truth upgrade (open Retraction Watch + key discipline), a click brain we train ourselves, and real GPU** — baaki sab isi ke upar phoolte jayega. ☠️👑

---

## 11. Gap closure status — 2026-12-01 evening ("invincible" pass)

| # | gap (honest 90/100 verdict) | status | evidence |
|---|---|---|---|
| 1 | click model cohort n=8 | **closed** | `clickmodel.py` v0.5 two models: thumb n=8 (metrics), title n=21 (170 ingest rows, 149 honestly unlabelled — dropped and counted, never imputed); LOOCV reported per model |
| 2 | long-form gates untested | **closed** | `tests/test_gates.py` 6/6 property tests, in CI; caught 3 real bugs (stage4 swallowed teardown rc=1, twist=None crashed the audit, breath groups ignored line boundaries) |
| 3 | memory journal empty | **closed** | 2 real predictions seeded in `data/sovereign.db`; calibrate honest on sparse data; exit-code doctrine (0 = instrument ran) enforced |
| 4 | thumbnail rotation needs owner OAuth | **code closed, 3 commands from owner** | `yt_oauth_setup.py` (steps → auth-url → exchange → prints `gh secret set` commands) + `sovereign-thumb.yml` rotation workflow ready; `thumbab.py` exchanges the refresh token itself |
| 5 | 3 transcripts missing (bJaLCK2msK0, c_nBGCTXHsw, j-XwFQWZZQo) | **machinery complete, IP wall proven** | radar runs 46685621441 + 46701881575: 9 web routes + 10 yt-dlp player clients + audio + whisper fallback all tried — YouTube bot-walls the whole datacenter IP (captions, meta AND audio). Cookie path (`YT_COOKIES` secret) and local-IP path are wired; one browser-extension export unlocks all of it |

Also fixed in the same pass: mission records no longer clobber same-day missions (`%F-%H%M%S`), social/memory exit codes follow the doctrine, and the proof fixture ledger (`c1 OK · c2 OK · c3 FAIL · c4 MISS · c5 ???? · c6 FAIL · BLOCKED c3,c6 · REVIEW c4,c5`) is now a committed byte-identical regression test.
