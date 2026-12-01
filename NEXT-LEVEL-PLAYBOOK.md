# NEXT-LEVEL STUDIO PLAYBOOK

Owner: Adil · Channels: Monarch Cam (`monarch-cam`), Extinct Life (`extinct-channel`)
Scope: Idea → Thumbnail → Script → Drive handoff → Video agent → Metadata → Publish → Feedback loop.
Engine rule: every 3D build uses `tools/monarch-v6-imax-sdk/`. Deprecated pipelines are banned.
Delivery rule: nothing is pushed to GitHub. Files stay in the workspace; final packages go to Google Drive.

---

## 0. The one-line thesis

**Thumbnail decides the click. Idea decides the thumbnail. So the idea is only real when a winning thumbnail already exists for it.**

Everything below exists to protect that order. We do not write a script for an idea that cannot win a thumbnail. We do not make a thumbnail for an idea that is already saturated.

---

## 1. Why the order is Thumbnail → Script, not Script → Thumbnail

Mr Beast's logic: the thumbnail and title are the product; the video is the delivery. If 100 people see the thumbnail and 3 click, the best script in the world reaches 3 people.

So the pipeline is:

```
IDEA  →  COVERAGE AUDIT  →  THUMBNAIL CONCEPT (3 options, scored)
      →  THUMBNAIL LOCK  →  SCRIPT (built to pay off the thumbnail)
      →  CLAIM LEDGER  →  DRIVE PACKAGE  →  VIDEO AGENT  →  METADATA  →  PUBLISH
```

The script is written **after** the thumbnail is locked, because the first 3 seconds of the script must visually deliver the exact promise the thumbnail made. Any other order produces a mismatch, and mismatch is the #1 cause of high-impression, low-retention Shorts.

---

## 2. Stage 0 — Channel setup (once per channel)

Before any idea work, these must be fixed and written down. No project starts until this sheet exists.

| Item | Monarch Cam | Extinct Life |
|---|---|---|
| Spine | Visible animal ability → hidden biomechanical control → real physical limit | Evidence-led extinct life; evidence vs inference vs illustration always separated |
| Language | English | English |
| Primary format | 9:16 Short (25–35 s) + 16:9 long (5:00) | 9:16 Short (25–35 s) |
| Palette | Obsidian `#0D121A`, Slate `#141D2B`, Chitin Amber `#D98A32`, Arthrodial Cyan `#3AD4BE`, Spine Gold `#F7C35F`, Limit Coral `#E86452`, Ink `#EEF3FA` | Evidence-neutral: slate base, amber evidence, cyan inference, coral warning |
| Forbidden | Pest/filth bait, spoken CTA, claiming 3D is lab footage | Gore, "cloning is coming" promises, unlabelled reconstruction |
| Subscriber state (baseline) | 3.82K subs, 82 videos, 2.18M views | 87 subs, 14 videos, 27.5K views |
| Job to be done | Break out of the insect niche with universal biomechanics | Build trust + reach with single-subject evidence stories |

**Output of Stage 0:** one `CHANNEL-SHEET.md` per channel, locked.

---

## 3. Stage 1 — Idea engine (the part we got wrong, now fixed)

We previously selected on demand alone. That produced a saturated topic (kingfisher/bullet train). The corrected process has **five gates, all mandatory, in this order**.

### 1A. Demand scan — official data only

Tool: `.github/workflows/youtube-outlier-scan.yml` → `tools/research-agent/outlier_scan.py`, official YouTube Data API v3.

```
gh workflow run youtube-outlier-scan.yml --ref <branch> \
  -f keywords="kw1,kw2,kw3,kw4,kw5" -f min_views=5000 -f max_subs=500000 \
  -f min_ratio=2.0 -f format=short|long -f lookback_days=365
```

Read the artifact from run annotations (`TOP1SCAN-nn-OF-nn` titles, gzip+base64), never from the artifact CDN.

**Pass condition (demand):** outlier multiple ≥ **100x** for Shorts, ≥ **30x** for long. Anything lower is noise, not demand.

### 1B. Coverage audit — the gate we skipped

For every surviving candidate, run `web_search` + `fetch_page` on the exact claim, then record:

| Metric | What to record | Kill threshold |
|---|---|---|
| Named publishers | Vox, BBC, Nat Geo, Colossal, PBS, Veritasium… | ≥ 2 major publishers on the exact claim → **kill** |
| Total distinct videos | Count on the exact claim, last 24 months | > 10 → **kill** unless gap is proven |
| Top existing view count | The biggest video on this exact claim | Shorts: > 3M → **kill**; long: > 5M → **kill** |
| Best existing format | Short / long / article only | Article-only or Hindi-only = **gap** |
| Recency | Newest strong video | < 6 months old and strong = **kill** |

**Pass condition (coverage):** ≤ 3 serious videos on the exact claim in the last 24 months, no major publisher, and top existing video under the thresholds.

### 1C. Gap reality check — no fake gaps

List what every existing video says, then write the gap as a sentence that a stranger could verify:

> "Every video says the kingfisher fixed the train. None of them show the pipe tests, the supercomputer run, or the owl that actually solved the loudest part."

If the gap sentence is "ours looks better" → **kill**. A gap must be **a fact others omit**, not a polish difference.

Verify the gap by opening the top 3 existing videos and confirming the omission. If one of them covers it, the gap is fake.

### 1D. Proof and safety gate

- **Visual provability:** 100% buildable in original 3D. No real footage needed, no stock, no reused frames.
- **Rights:** all geometry original; sources cited; no CC-NC, no "free download" assumptions.
- **Brand safety:** no gore, no animal distress bait, no medical/financial claims, no danger-porn, no doomer predictions.
- **Claim density:** at least 3 citable published findings, one of which is a surprise.

Any single failure → **kill**, no exceptions.

### 1E. Score and decide

Score with `tools/extinct-studio/scorecard.js` (eight weighted dimensions, 100 points). Gates: `claimLedgerComplete`, `titlePromiseClear`, `proofPossible`, `ownerSelection`.

- Score ≥ **85** and all gates green → **advance to thumbnail stage**.
- Score ≥ 85, owner gate red → **present to owner** (Adil decides).
- Score < 85 → **park**, do not force.

**Idea log:** every killed idea is logged with the kill reason. Without that log we re-litigate the same bad ideas.

---

## 4. Stage 2 — Thumbnail first (highest budget, highest priority)

This is where most of the creative spend goes. Three concepts minimum, then one lock.

### 2A. Non-negotiables

- **One focal subject.** A single object or animal occupies 45–65% of the frame. No collages.
- **Three-second read.** If the idea is not understood in 3 s at 168×94 px (mobile preview), it fails.
- **Max 3 words of text**, ideally 0–2. Text supports, never explains.
- **Contrast:** subject separated from background by ≥ 40% luminance difference, or by a hard rim light.
- **Curiosity gap:** the image must show something *physically wrong or impossible* — an egg with a clock, a bone with a bite taken out, a train nose shaped like a beak.
- **Color discipline:** use only the channel palette plus one accent. Accent marks the single most important pixel.
- **Safe zones:** bottom 20% clear (Shorts UI), right 15% clear (duration), no critical detail under the play button.
- **Never lie.** The thumbnail must be a frame that exists in the video within the first 5 seconds, or a literal visual of the claim.

### 2B. Design process (per concept)

1. Write the thumbnail sentence: **"Subject + impossible detail + implied question."**
2. Sketch 3 variants: macro-detail, scale-contrast, and split-frame.
3. Generate with `generate_image` at 16:9 for long, 9:16 for Shorts, using the channel palette.
4. Downscale to 168×94 and view. If the subject is unclear, discard. No rescue by text.
5. Check the safe zones and the text-free readability.
6. Score each concept 0–5 on: focal clarity, contrast, curiosity gap, honesty, mobile read.

**Lock rule:** concept must score ≥ 4 on all five. Otherwise generate a new set.

### 2C. Title as part of the thumbnail

The thumbnail and title are one unit. Title rules:

- ≤ 45 characters for Shorts, ≤ 60 for long.
- One concrete noun + one number + one unresolved word.
- No clickbait the video cannot pay off in the first 5 s.
- Test both orders: number-first vs noun-first.

### 2D. Output of Stage 2

`02-thumbnail/` contains:
- `thumbnail-brief.md` — 3 concepts, scores, kill reasons
- `thumb-v1a.png`, `thumb-v1b.png`, `thumb-v1c.png` — full size
- `mobile-test.png` — 168×94 grid of all three
- `title-options.md` — 5 titles, ranked, with character counts
- `locked.md` — the winning concept, why, and the exact first-frame obligation it imposes on the script

---

## 5. Stage 3 — Viral script (written to pay off the thumbnail)

### 3A. Hard specs

**9:16 Short**

| Spec | Value |
|---|---|
| Runtime | 25–35 s (target 33) |
| Words | 70–85 spoken |
| Sentence | max 12 words, avg 7–9 |
| `[3D_CUE]` | every 2–3 s |
| `[TWIST_BEAT]` | once, before the reveal |
| `[SFX_CUE]` | every beat |
| Ending | loop line identical to frame 0 |
| Audio | −16 LUFS, −1.5 dBTP |

**16:9 long**

| Spec | Value |
|---|---|
| Runtime | 5:00 target (up to 9:00) |
| Words | ~720 at 144 WPM |
| Beats | opening promise, early visual proof, evidence context, uninterrupted contact mechanism, counterexample/bet twist, real failure limit, understanding reprise |
| Audio | −19 LUFS, −1.5 dBTP |
| Crop rule | never crop long → Short; the Short gets its own script |

### 3B. Write order

1. **Hook bake-off:** 5 hooks (Negative/Danger, Impossible Scale, Counter-Intuitive, Hidden Mechanism, Direct Challenge). Score sync / curiosity gap / clarity. Pick #1.
2. **Payoff line:** write the reveal first, then build backwards.
3. **Beat sheet:** one line per beat with seconds and word count.
4. **Script:** cues, twist, SFX, pronunciation notes.
5. **Read-aloud test:** time it. If it runs over 35 s, cut words, never speed up.

### 3C. Claim discipline

Every factual line goes into `claims.json` with a category: `published-finding`, `measured`, `derived-calculation`, `modelled-reconstruction`, `illustrative-animation`, `hypothesis`, `unknown-limitation`. Validate with `validateClaims()`.

Rules:
- Published findings need `basis` + `evidenceIds`.
- Modelled/reconstructed frames get an on-screen label.
- Never present inference as observation.
- Never claim a reconstruction is footage.

### 3D. Output of Stage 3

`03-script/` contains `story.json`, `claims.json`, `script-locked.md`, `hook-bakeoff.md`, `pronunciation.md`, `stage3-handoff.md`.

---

## 6. Stage 4 — Drive handoff (for the video agent)

One folder per project, same structure, fixed naming. The video agent must be able to build from this folder alone, with no chat context.

```
/PROJECTS/<channel>/<project-slug>/
  00-brief/brief.md                  idea, angle, promise, kill log
  01-research/research.json          sources + findings + gaps
  01-research/sources.md             every URL, license, what it supports
  02-thumbnail/thumbnail-locked.png  the final 16:9 or 9:16 artwork
  02-thumbnail/title-options.md      ranked titles with char counts
  03-script/script-locked.md         full script with cues
  03-script/story.json               machine-readable beats
  03-script/claims.json              claim ledger
  03-script/vo-script.txt            clean narration only, no cues
  03-script/stage3-handoff.md        asset list, palette, timings, audio spec
  04-metadata/metadata.md            title, description, tags, chapters
  05-refs/                           reference stills, competitor frames (reference only)
```

**File naming:** `<channel>-<project>-<type>-v<N>.<ext>`. Example `monarch-egg-clock-script-v1.md`.

**`vo-script.txt` rule:** plain narration only, one sentence per line, no cues, no brackets. This is the file the voice tool reads.

**`stage3-handoff.md` rule:** must contain, in this order — runtime and word count, beat table with timestamps, per-beat 3D asset list, palette hexes, audio spec, label list ("simulation", "reconstruction", "illustration"), attribution lines, and the loop requirement.

Delivery: upload the folder to Drive, share the link, confirm the files open with correct permissions.

---

## 7. Stage 5 — Metadata (before publish, not after)

### 5A. Title

- Shorts: ≤ 45 chars, front-loaded noun, no emoji spam, one number.
- Long: ≤ 60 chars, promise + stake, no "you won't believe".

### 5B. Description structure

```
Line 1: the promise, restated in one sentence (this is what search indexes).
Line 2: blank
Line 3-6: 3–5 bullets of what the viewer learns (each a searchable phrase).
Line 7: Sources — full citations with DOI/URL.
Line 8: Attribution/credit line (artist, institution, community name).
Line 9: "Made with AI" disclosure where applicable.
Line 10: chapter timestamps (long only, min 3).
```

### 5C. Tags and hashtags

- 8–12 tags: 2 broad, 4 niche, 3 long-tail question phrases, 1 channel tag.
- 3 hashtags in description only, never in title.
- No competitor names, no misleading tags.

### 5D. Pinned comment

One comment that does three jobs: adds one fact not in the video, asks one question, links the related video. No "subscribe" begging.

### 5E. Output

`04-metadata/metadata.md` with title, description, tags, hashtags, pinned comment, thumbnail filename, category, language, and the publish checklist.

---

## 8. Stage 6 — Feedback loop (this is what makes it compound)

Within 72 h of publish, record in `metrics.md`:

- Impressions, CTR, average view duration, view-per-swipe ratio.
- Retention curve: where the drop happens (first 3 s / twist / end).
- Which thumbnail was used, and the CTR vs the channel median.
- Comment themes: what confused people.

Then apply one rule: **if the drop is in the first 2 s, the thumbnail or the hook is wrong — not the script.** If the drop is at the twist, the promise was unclear. If the drop is at the end, the loop is broken.

Every finding updates the job spec, not just the next video.

---

## 9. Roles: who does what

| Step | I do | You do |
|---|---|---|
| Demand scan | Run workflow, parse annotations, tabulate | Approve keyword sets |
| Coverage audit | Search, open top videos, verify gaps, kill log | Sanity-check the kills |
| Idea pick | Score, present top 3 with reasons and kill reasons | Final call |
| Thumbnail | 3 concepts, mobile tests, scores, title options | Pick the concept |
| Script | Hook bake-off, script, cues, claims ledger, validation | Read aloud, approve |
| Drive handoff | Build folder, upload, share link | Pass to video agent |
| Metadata | Title, description, tags, pinned comment | Final wording veto |
| Metrics | Log and diagnose | Share numbers |

---

## 10. Quality gates summary (the checklist that must be green)

**Before thumbnail:** demand ≥ threshold · coverage ≤ threshold · gap verified by opening top 3 videos · 3D-buildable · rights clean · brand-safe · score ≥ 85.
**Before script:** thumbnail scores ≥ 4/5 on all five axes · mobile test passes · title ≤ char limit · thumbnail promise is filmable in 3 s.
**Before Drive:** 85-word / 12-word / cue-timing checks pass · claims validated · attribution present · handoff block complete.
**Before publish:** metadata complete · disclosure present · safe zones checked · no spoken CTA · loop verified frame-to-frame.

One red gate = stop. We do not ship with a red gate and we do not "fix it in post".

---

## 11. Failure modes we have already hit (so we do not repeat them)

| Failure | What happened | New rule |
|---|---|---|
| Demand-only selection | Kingfisher long pick; 8 years of Vox/BBC coverage ignored | Coverage audit is mandatory before scoring |
| Fake gap | "Our version looks better" | Gap must be a fact others omit, verified by opening their videos |
| Thumbnail after script | Script promise and thumbnail promise drifted | Thumbnail locks before script starts |
| Long-form demand assumed | Only 101x relevant long outlier, off-spine | Long needs its own demand proof or an explicit risk note |
| Hidden subscriber counts | All scan rows `subscriber_count_known:false` | Never claim small-channel virality |
| Thumbnail downloads blocked | `i.ytimg.com` SSL fail, image search noise | Visual audit via `fetch_page` metadata; say "unaudited" out loud |

---

## 12. Cadence

**Per project:** research + audit 1 session · thumbnails 1 session · script 1 session · metadata 1 session.
**Per week:** 3 projects in flight max — one in research, one in thumbnail, one in script. More than three and the audit quality collapses, which is exactly how the kingfisher mistake happened.

**Standing rule:** if a stage cannot be finished properly in its session, it does not advance half-done.
