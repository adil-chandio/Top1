# 🛠️ SKILLS → WORKFLOW INTEGRATION (polar-bear-3d)

> User order (2026-12-10): "yeh saari skills cheezen haamre is workflow me lao kaam me lao" —
> all `.agents/skills/` packages are now LIVE stages of the 8-min video pipeline.

## 🔁 THE PIPELINE (skill → stage → deliverable)

| Stage | Skill(s) | Kya karta hai | Deliverable |
|-------|----------|---------------|-------------|
| 1️⃣ RESEARCH | huashu-research, huashu-info-search | staged research + cross-check (Fossil transcript = base!) | research/*.md |
| 2️⃣ SCRIPT | **huashu-script-polish** + **tramstop-skill** | spoken-style pass (150–180 wpm!), de-AI-ify, evidence-first | SCRIPT-8MIN (VO-locked!) |
| 3️⃣ HOOK/TITLE/THUMB | **mrbeast-skill** + **huashu-video-check** + **huashu-gpt-image** | strong-contrast titles, result-first thumbnail, hook audit | title/thumbnail plan ✅ below |
| 4️⃣ 3D FIGHT ENGINE | (our page_v10 engine!) | rounds, bear, opponents, captions, verdicts! | V10 renders |
| 5️⃣ EXPLAINER SEGMENTS | **huashu-art-motion** (t1_3b1b / y1_kurzgesagt / t3_finance_chart) | the 5 X-RAY DIVES + hero-stats charts! | artmotion/*.mp4 |
| 6️⃣ STYLE BEATS | huashu-art-motion style recipes (35_shinkai, 25_ghibli, 28_monet…) | mystery/tease art cards, end-cards | style frames |
| 7️⃣ QA GATES | huashu-art-motion qa.py/film_gate/deliver.py + **darwin-skill** + our qa_framecheck | red-light = NO delivery; evaluate→improve→keep/rollback | qa/*.json |
| 8️⃣ OUTRO/RETENTION | mrbeast retention rules + huashu-video-outline | "Do you agree?" comment-bait + tally payoff! | final cut |

## 🎬 mrbeast-skill + video-check → TITLE & THUMBNAIL PLAN (formula-applied!)

**Rule = ONE strongest contrast, not a list. Result-first thumbnail. Hook = confirm in 3s.**

| Formula | Candidate title |
|---------|----------------|
| 数量对比 (small vs big) | **1 Polar Bear vs The ENTIRE Ice Age** |
| 结果反转 (reversal) | **The Ice Age's Top Predator… Was NOT a Bear** |
| Question gap (Fossil-proven!) | **Could a Polar Bear Beat Every Ice Age Predator?** ✅ (our current!) |
| Streak/stat | **8 Predators. 1 Bear. The Tally Will Hurt.** |

**PICK (A/B test!):** "Could a Polar Bear Beat Every Ice Age Predator?" (curiosity gap + proven 3.3M-view formula) vs "1 Polar Bear vs The ENTIRE Ice Age" (number contrast).
**Thumbnail:** bear face (close, readable!) vs saber silhouette + gold stat "10 FT / 1,100 LB" + tiny "2-4-1?!" = RESULT tease! (3 elements max!)
**Hook audit (video-check 承接):** cold open 0–3s = the question → CONFIRMED ✅ mid = mystery surprise ✅ end = tally payoff + question to comments ✅.

## 🦴 ART-MOTION SEGMENTS (the X-RAY MOAT!) — status

| # | Segment (from script!) | Grammar | Status |
|---|------------------------|---------|--------|
| X2 | **10cm FAT ARMOR = THE SHIELD** (saber vs fat cross-section!) | t1_3b1b | ✅ `artmotion/xray2_fatarmor.json` RENDERED! |
| X1 | Bite-skull jaw mechanics (1,200 PSI!) | t1_3b1b | queued |
| X3 | Claw-swipe force physics (8,500 lb!) | t3_finance_chart | queued |
| X4 | Venom + serration wound (clinical!) | y1_kurzgesagt | queued |
| X5 | Spear mechanics vs hide/fat/ribs (the intelligence X-ray!) | t1_3b1b | queued |
| S1 | Hero stats chart (swim 400mi, drag 500lb whales!) | t3_finance_chart | queued |

## 🚦 QA/DELIVER LAW (from art-motion + user's zero-flaw rule!)
- storyboard lint → red light = FIX BEFORE RENDER.
- deliver.py/film_gate = red light = NEVER deliver broken.
- darwin-skill loop on every segment: test → measure → keep or rollback.
- Every Drive mp4: `-movflags +faststart -vf scale=1280:720 -profile:v main -level 3.1 -pix_fmt yuv420p`.
