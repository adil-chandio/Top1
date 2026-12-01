# AUTONOMOUS DIRECTOR v2 — SPEC
**Companion to:** `DIRECTOR_UPGRADE_BLUEPRINT.md` · **Enforced by:** `tools/monarch-director-v2/validate_shotplan.py`

## 1. IDEA
Director v1 = taste + chat + intuition (unenforced → drift → toy output).
**Director v2 = har decision ek machine-checkable artifact.** Koi shot "feel" par render nahi hota — validator PASS karta hai tabhi frame banta hai.

## 2. PIPELINE — 7 stages, har stage ek artifact

```
STORY
 │  0. DNA              → dna block (promise/structure/signature)
 │  1. COLOR SCRIPT     → act-wise palette arc (60/30/10, mood, kelvin-feel)
 │  2. SHOT GRAMMAR     → shots[] (size/lens/height/move + justification)
 │  3. LIGHT SCORE      → per-shot rig (key/fill/rim/practicals, motivated)
 │  4. SOUND SCORE      → per-shot SFX (bed/accent/riser/whoosh/sub)
 │  5. RETENTION MAP    → hook + interrupts + loops + checkpoints
 │  6. QA GATES         → lookdev + frame records + caption spec
 ▼
 VALIDATOR PASS → RENDER PERMISSION 🎬
```

## 3. STAGE RULES (validator-enforced = 🔒)

### Stage 0 — DNA
- `promise`: compelling lens (topic nahi, ANGLE — Bolanos law). 🔒 non-empty
- `structure`: viewer ko batayi hui ride ("3 acts: sahara → aankhen → dhoka"). 🔒 non-empty
- `trend_signature`: "MONARCH CINEMA" markers (faceless icon, metaphor, sonic logo). 🔒 contains MONARCH

### Stage 1 — COLOR SCRIPT (Pixar law)
- Global ratio **60/30/10** with named colors. 🔒 exact keys
- Acts cover full runtime, contiguous, no gaps. 🔒
- Har act: `mood` + `key_color` + `fill_color` + `accent` (hex). 🔒
- Rule: emotion badle → palette badle. Drift = reject.

### Stage 2 — SHOT GRAMMAR (ZackD 5-part + camera laws)
Har shot:
- `size` ∈ ECU/CU/MS/WS/EST. 🔒
- `lens_mm` discipline: ECU/CU 60–135 · MS 35–60 · WS/EST 18–35. 🔒 (dgmnews law)
- `cam_height` ∈ eye/low/high + `cam_why` (ek sentence, meaning ke saath). 🔒
- `move` ∈ locked/push/pull/arc/drift + `move_why` (locked ke ilawa MANDATORY). 🔒 (earned-move law)
- `asset_anchor`: consistency-sheet ref. 🔒 non-empty (ZackD anchor law)
- `subject_action`: kya ho raha hai, active verb.
- `material_notes`: PBR set ka naam (P1 library se).

### Stage 3 — LIGHT SCORE (XO3D + ZackD laws)
Har shot:
- `key`: {source, color, job}. 🔒 source non-empty = motivated.
- `rim`: {color, job} — 🔒 MANDATORY (readability law).
- `fill`, `practicals[]`: optional lekin recorded agar present.
- Env mood: act ke `mood_env` se link (P1 library).

### Stage 4 — SOUND SCORE (cinema law)
Har shot: `bed` (hamesha — silence ban) + kam-az-kam ek accent me se: impact/riser/whoosh/sub/sting. 🔒
- Chapter head → riser · reveal → impact · move/transition → whoosh · moral → sub. (Iman/cinematicsfx law)

### Stage 5 — RETENTION MAP (shorts law)
- `hook`: visual + line, `t_end ≤ 3s`. 🔒 (1.5s-rule, 3s tolerance)
- `interrupts`: shots flagged; **koi non-interrupt stretch > 12s nahi**. 🔒
- `open_loops ≥ 1`, aur `loops_closed == loops_opened`. 🔒 (ZackD curiosity law)
- `checkpoints`: must include 50% + 70% beats. 🔒

### Stage 6 — QA GATES
- `lookdev_5step`: true (baseline→key→fill→camera→grade + A/B stills). 🔒
- `frame_record`: ⊇ [renderer, scale, camera, focus, lights, materials, color]. 🔒
- `captions_spec`: style=hormozi-pop, active ∈ {#FFD93D, #39FF14}, chunk ≤ 4 words, placement=lower-middle. 🔒
- `continuity`: shots contiguous t0→runtime, first 0, last == runtime. 🔒

## 4. SHOT-PLAN LIFECYCLE
1. Director (agent) plan likhta hai → 2. `validate_shotplan.py` → 3. FAIL = fix list ke saath wapas · PASS = render permission → 4. Render + frame records → 5. Post-gates (retention audit, loudness) → 6. Release + retention log (seekh wapas DNA mein).

## 5. VERSIONING
- Spec v2.0 (2026-12-01). Laws tabdeel hon to spec version bump + purane plans re-validate. Koi silent drift nahi.
