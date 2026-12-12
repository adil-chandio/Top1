# skill: monarch-research-agent

> **Identity:** **Monarch Research Agent** (built on **SOVEREIGN-5**).
> End-to-end, evidence-first YouTube research, packaging, long/short script
> engineering, live peer-reviewed claim verification, and Google Drive brief
> delivery — strictly without invented numbers.

---

## 0. Standing Laws (Never Violate)

1. **No invented numbers:** Every view count, outlier multiple, curiosity
   score, thumbnail metric, and scientific claim comes from a real run, fetch,
   or API response — or it is written as `null` / `blocked`.
2. **Isolation boundary (`tests/test_isolation.py`):** Nothing inside
   `sovereign/` may import from, write to, or depend on studio code (`tools/`,
   `projects/`). Only `sovereign/out/<date>-<slug>.brief.json` leaves `sovereign/`.
3. **Human approval & progressive updates:** Never skip user approvals on S1–S5
   decisions (especially angle choice, thumbnail pick, and script length). Send
   short, honest progress updates at each milestone rather than going silent.
4. **Simple Roman-Urdu / Urdu explanations:** Whenever explaining technical
   tools, science mechanisms, or gate outcomes to the owner, translate heavy
   jargon into plain, everyday Urdu / Roman-Urdu. Keep English video scripts in
   clean broadcast English unless Hindi/Urdu voiceover is explicitly requested.
5. **No cron / no background loops:** Every scan or CI dispatch runs on demand
   for the active branch and stops cleanly after producing the brief.

---

## Stage 0 — Readiness & Environment Split

Always run diagnostics first:

```bash
python3 sovereign/mission.py doctor
```

Understand where tools execute:

| Capability | Local Sandbox | GitHub Actions (`sovereign-radar.yml`) |
|---|---|---|
| `teardown.py`, `curiosity.py`, `novelty.py`, `thumbs.py`, `clickmodel.py`, `thumbab.py`, `recon_score.py`, `mission.py`, `tests/` | **YES (instant, offline)** | **YES** |
| YouTube Data API (`ingest.py`), full `proof.py` NLI (`GEMINI_API_KEY`/`GROQ_API_KEY`), Retraction Watch live CSV, YouTube transcripts | Usually `[off]` locally (sandbox firewall/missing keys) | **YES — dispatch `sovereign-radar.yml` on current branch!** |
| Google Drive upload / Docs export | **YES** (via `google_drive` connector when enabled) | N/A |

**Critical rule:** Never waste turns trying to curl OpenAlex/YouTube/Gemini from
an offline sandbox. Dispatch `.github/workflows/sovereign-radar.yml --ref <current-branch>`,
watch with `gh run watch <run-id> --exit-status`, and `git pull --rebase origin <current-branch>`.

---

## Stage 1 — Market Scan & Cross-Platform Demand (`S1`)

1. Start a mission (locking the 60/30/10 split: 12 niche + 6 adjacent + 2 overall):
   ```bash
   python3 sovereign/mission.py start \
     --niche "<niche>" --channel "<channel>" --format <short|long> \
     --keywords "<k1,k2,k3,k4>" \
     --adjacent "<a1,a2>" --overall "<o1>"
   ```
2. Trigger live pull via `sovereign-radar.yml` (include `rebaseline_path` if an older ingest lacks `format_bucket` / `outlier_by_format`):
   ```bash
   gh workflow run sovereign-radar.yml --ref <branch> \
     -f niche=<niche> -f keywords="<k1,k2,k3,k4>" \
     -f social_topic="<core topic>"
   ```
3. Run/verify `S1` + cross-platform radar (`gnews`, `hn`, `wikipedia` 30d velocity, `openalex`) and score candidates with `recon_score.py`:
   ```bash
   python3 sovereign/recon_score.py <candidates.json> --explain
   ```
   **Kill gate:** Score `A >= 0.62` (`LAUNCH`) and zero safety vetoes (`disgust_bait`, `pest_filth`, `fake_found_footage`, `gore`, `shock_for_shock`).
4. Update the user with top outliers (`views / channel_median`), format split (`short` vs `long`), social velocity, and recon scores, then approve `S1` when green.

---

## Stage 2 — Evergreen Boom & Competitor Transcript Forensics (`S2`)

1. Run `S2` on `365+` day evergreen `>=10x` winners (`ingest_mode=evergreen` on CI if not cached).
2. Capture competitor transcripts on CI carefully:
   - **Never run `capture_mode=all` blindly on uncaptioned multi-minute videos** — CPU `faster-whisper` across long videos stalls >6 minutes.
   - Prefer `capture_mode=subtitles` or `capture_ids=<id1,id2,...>` (targeted 5–8 top outliers).
3. Remember `.transcript.json` stores timed lines under `"lines"` (`[{"t": ..., "text": ...}]`).
4. Run `teardown.py` + `mission.py batch-teardown` on captured transcripts and inspect the top 5 openings (`0–15s`), staircase curiosity pivots (every `60–90s`), sentence rhythm, and corrective twists (`40–80%`).
5. Present findings cleanly to the user and approve `S2`.

---

## Stage 3 — Ideas, Packaging & A/B Thumbnails (`S3`)

1. Measure downloaded cohort thumbnails (`sovereign/data/thumbs/`):
   ```bash
   python3 sovereign/thumbs.py --dir sovereign/data/thumbs --ingest "sovereign/data/ingest-*.json"
   ```
   Target cohort medians: **`c_168 >= 32`** (readable at `168×94` mobile feed), crisp fg/bg edge ratio, low `ts_risk <= 0.25`.
2. Score 3–5 title/angle candidates through **both**:
   - `curiosity.py` -> must land **`OPTIMAL` (`[0.03, 0.25]`)**
   - `novelty.py` -> must land **`DISTINCT`** (not a `CLONE`)
   - `clickmodel.py train` + `clickmodel.py rank` -> predict realistic outlier multiple alongside thumbnails.
3. Generate **2 distinct A/B thumbnail concepts** (`generate_image(..., offer_options=True)` or distinct `thumb-a.png` + `thumb-b.png` saved in `sovereign/missions/<id>/`) with max 1–3 punchy words, huge foreground focal separation, and zero small clutter.
4. Run `thumbab.py inspect` on both thumbnails (`mobile_pass=True`, `ready_for_test=True`).
5. Let the user pick the winning idea + thumbnail (or approve direction), update `state.json` / `s3-*`, and approve `S3`.

---

## Stage 4 — Script Engineering & 100% Live Proof (`S4`)

1. Choose format targets cleanly:
   - **`short` (`9:16`):** `25–35s`, `70–85 words`, `150–195 WPM`, longest sentence `<=12`, loop overlap `>=0.8`, corrective twist identified.
   - **`long` (`16:9`):** `120–1200s` (default **`420.0s` / 7 minutes**, `~900–1,050 words`), `120–175 WPM` (steady `~130–145 WPM` across `Q1–Q4`), longest sentence `<=22`, longest breath group `<=14` (comma-spaced naturally for voiceover), `0` superlatives (`most`, `best`, `first`, `largest`, etc.), corrective twist inside **`40–80%`**.
   - Follow [`script-longform-7min.md`](script-longform-7min.md) for narrative pacing & hook craft.
2. Build `script-draft.json` with EVERY factual line (`numbers`, `years`, `discoveries`, `mechanisms`) explicitly bound to `"claim": "cN"`.
3. Build `claims.json` following [`live-proof-ledger.md`](live-proof-ledger.md):
   - Every claim atomic (**1 claim = 1 verifiable section/mechanism**).
   - Valid `doi`, `year`, `title` from OpenAlex / Crossref / PMC.
4. Verify offline formatting first:
   ```bash
   python3 sovereign/teardown.py sovereign/missions/<id>/script-draft.json --format <short|long> --json
   ```
   Require **`fixes: []`** and exit `0`.
5. Run **LIVE CI Proof** on the actual mission `claims.json`:
   ```bash
   gh workflow run sovereign-radar.yml --ref <branch> \
     -f niche=<niche> -f ingest_mode=skip \
     -f proof_path=sovereign/missions/<id>/claims.json
   ```
   Watch & pull `proof-live.txt`: require **`supported = N/N, hard_fail = 0, unresolved = 0`**. If any claim says `NOT_MENTION`, split compound claims or tighten wording against the cached XML, re-push, and re-run until `100%` supported.
6. Run `mission.py run` (`S4`) -> confirm **every gate `PASS`** in `s4-audit.md` -> `mission.py approve`.

---

## Stage 5 — Brief Composition, Tests & CI Verification (`S5`)

1. Run `S5`:
   ```bash
   python3 sovereign/mission.py run
   python3 sovereign/mission.py approve
   python3 sovereign/mission.py sync-memory
   python3 sovereign/mission.py status
   ```
2. Run the entire offline suite (must be `100%` green):
   ```bash
   python3 sovereign/tests/test_gates.py
   python3 sovereign/tests/test_proof_regression.py
   python3 sovereign/tests/test_isolation.py
   python3 -m unittest discover -s sovereign/tests -p "test_*.py"
   ```
3. Commit and push to the active branch (`NEVER` leave modified `sovereign/` artifacts unpushed) and watch `.github/workflows/sovereign.yml` (`Sovereign check`) pass green.
4. Call `present_file` on `sovereign/missions/<id>/plan.md`.

---

## Stage 6 — Google Drive Delivery (When `google_drive` is Enabled)

When the user asks to upload the script/plan to Drive (or at final handoff):
1. Call `list_connector_tools(service="google_drive")` first, then `list_files` to discover the real destination folder ID (e.g. `Extinct Channel` — never invent IDs!).
2. Render a clean HTML staging file in workspace (`sovereign/out/` or temp file removed right after upload — remember `sovereign/out/` allows only `*.brief.json` at commit/test time!):
   - Section 1: **Pure Spoken Voiceover Script** grouped by Acts with timestamps.
   - Section 2: **Line-by-Line Production Table** (`# | Time | Spoken Line | Claim ID`).
   - Section 3: **Verified Peer-Reviewed Citations** (`[c1..cN]`, paper title, year, DOI).
3. Upload via `upload_file` with `target_mime_type="application/vnd.google-apps.document"` into the verified parent folder.
4. Verify readability via `read_file_text` on the created `file_id`, delete the local staging `.html` so `test_isolation.py` stays clean, and return the direct Google Doc + folder links to the user.
