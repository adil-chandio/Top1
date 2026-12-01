# Thumbnail plan — the whole thing, before any pixels

Date: 25 Nov 2026 · Applies to: Zhùr wolf pup (Extinct Life) and The Egg Clock (Monarch Cam)
Status: **plan for approval.** Nothing is rendered against it yet.

---

## 0. Why the last two thumbnails failed

Both were **resolved images**. Everything in frame was finished, lit, and explained by the text. A finished image asks no question, so the brain files it as "seen" and keeps scrolling.

Measured proof from the audit set (`thumbnail-audit-2026-11-25.md`, 59 thumbnails total across two runs):

| Thumbnail | Views | What it actually shows |
|---|---|---|
| "I couldn't believe my eyes that I found it" | 146M | An object you **cannot identify** — dark, half out of frame |
| "खुदाई के समय अचानक यह क्या मिल गया" | 71M | An **arrow** at a small indistinct thing in dirt |
| "Guess the Animal" | 669M | A brown blob on a white card — **unidentifiable on purpose** |
| "Found a Frozen Dinosaur under the ice" | 73M | A shape **behind ice**, not a specimen shot |
| "Catching A Frozen Iguana" | 25M | Body **partly out of frame**, bright field |
| "Strange Object Floating In Space" | 25M | Object **cropped**, subtitle says "not what you think" |

The winners in this genre all hide something. The losers in the same genre are the clean product shots. My two thumbnails were clean product shots.

**The single rule that follows:** the thumbnail must be an *unfinished sentence*, and the video is the last word.

---

## 1. What the thumbnail has to do (job spec)

1. Stop a thumb at 168×94 in under 0.4 s.
2. Plant **one** specific question, in the viewer's own words.
3. Refuse to answer it. No age, no number, no explanation that closes the loop.
4. Point at the video: the answer exists, and it is inside.
5. Survive the channel's safety rules: no gore, no bait, no false claim.

If a concept cannot state its question in one short sentence, it is dead regardless of how good it looks.

---

## 2. The mechanic library (7 tools, each backed by data)

| # | Mechanic | How it works | Evidence |
|---|---|---|---|
| M1 | **Occlusion** | Subject behind ice / muck / fog / glass. The brain completes a shape it cannot verify. | 146M, 73M, 25M entries |
| M2 | **Unidentifiable subject** | Something is in frame but has no label the viewer can give it. | 669M "Guess the Animal" |
| M3 | **Pointer at a small thing** | Arrow, circle, or a hand indicating a detail too small to read. Only works when the object is genuinely ambiguous. | 71M |
| M4 | **Contradiction** | Text and image disagree: text says "this isn't an egg" while the image is clearly egg-shaped. | 146M, 25M ("not what you think") |
| M5 | **Scale violation** | A familiar reference object makes the size impossible. | 71M shovel-in-hand framing |
| M6 | **Frozen mid-action** | The instant is caught mid-event, so the outcome is unknown. | 25M iguana, 146M reach-in |
| M7 | **Structure where skin should be** | Inner anatomy visible on something alive or everyday. | 150M tricuspid, 147M gut |

**Failure archetypes (mine):** museum-catalogue lighting, subject fully resolved, text that states the conclusion, clean centred product shot.

### Measured envelope for the curiosity genre (n=10, mystery/discovery/frozen set)

| Metric | Median | Target band for ours |
|---|---|---|
| Mean luminance | 61.6 | 45–85 |
| Saturation | 79.2 | 70–130 |
| Edge density | 621.5 | 350–1200 (texture is allowed here) |
| Contrast p90–p10 | 136.5 | ≥ 135 |
| Focal highlight area | 5.0% | 5–15% |

Note: this genre tolerates far more visual noise than the clean-anatomy genre (edge median 622 vs 392). Ice scratches, frost and grain are on-brand here, not clutter.

---

## 3. Hard gates (any single failure kills the concept)

- **G1 Question gate:** one question, ≤ 12 words, written down before rendering.
- **G2 Blind gate:** a stranger shown the image for 3 s must ask a question *in the same family* as G1.
- **G3 168×94 gate:** the anomaly is still visible at 168×94.
- **G4 Truth gate:** the claim ledger pays the promise exactly; no overreach.
- **G5 Safety gate:** no blood, no wounds, no decay bait, no fake "found footage", no misleading "real" claim on a reconstruction.
- **G6 Originality gate:** image is not a copy of the top competitor thumbnail in the same keyword.

---

## 4. Scoring rubric (per concept, 0–5 each, max 35, pass ≥ 28)

| Code | Criterion | 5 means |
|---|---|---|
| Q | Question sharpness | viewer can ask it in under 10 words, unprompted |
| L | Legibility at 168 px | anomaly readable in one glance |
| A | Anomaly strength | something wrong / impossible / blocked |
| U | Unresolved-ness | image does not answer its own question |
| T | Truth | the video pays it, ledger supports it |
| S | Safety | clean under channel rules |
| D | Differentiation | not the same as the niche's top 10 |

**Instant kill:** any score of 0–1 on U, T or S.

---

## 5. Extinct Life — Zhùr wolf pup

### 5.1 Concept table

| ID | Concept | Question it plants | Q | L | A | U | T | S | D | Total |
|---|---|---|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| Z-A | **Thawing out**: pup half-released from ice, meltwater running, droplets in the air, one clear eye closed | "Is she thawing right now?" | 5 | 4 | 5 | 4 | 4 | 4 | 4 | **30** |
| Z-B | **Gloved hand in muck**: headlamp cone, hand lifting a fur-covered shape out of black permafrost | "What did they just pull out of the mud?" | 5 | 4 | 4 | 5 | 4 | 4 | 5 | **31** |
| Z-C | Behind scratched ice, **no age in image** (fix of v3) | "Is that thing alive?" | 5 | 4 | 4 | 3 | 5 | 5 | 4 | 30 |
| Z-D | Empty eye socket as the hero | "Why does she have no eyes?" | 5 | 3 | 5 | 4 | 4 | 2 | 4 | 27 ✗ safety |
| Z-E | Pup vs human palm for scale | "How small is she?" | 3 | 4 | 2 | 3 | 5 | 4 | 3 | 24 |
| Z-F | Museum glass with a visitor's reflection over her face | "Why is this behind glass?" | 4 | 3 | 2 | 3 | 5 | 5 | 4 | 26 |
| Z-G | Salmon skeleton ghosted inside the muzzle | "Why was she eating fish?" | 4 | 2 | 3 | 4 | 3 | 5 | 4 | 25 |
| Z-H | Pup embedded in a muck wall, only headlamp light | "What is that in the wall?" | 4 | 3 | 4 | 5 | 4 | 5 | 4 | 29 |

**Recommended: Z-B as primary, Z-A as the A/B alternate.** Z-B wins on FOMO — someone is mid-discovery, and the frame ends before the answer. Z-A wins on emotion (a face you can read) and is the safer render.

### 5.2 Z-B spec (primary)

- **Question:** "What did they just pull out of the mud?"
- **Layers:** (1) black permafrost wall with a raw cut face, (2) a gloved hand entering from the lower right, fingers under a fur-covered form, (3) headlamp cone from upper left, dust motes in the beam, (4) fur catching light — nothing else lit.
- **Copy:** main line `THEY FOUND THIS` (white) · second line `IN THE MUD` (cyan) · no age, no date, no "57,000".
- **Why no age:** the age is the *answer*. Putting it on the image closes the loop before the click.
- **Risk:** the gloved hand is a reconstruction, not the actual 2016 photo. Label the video, never the thumbnail. If that feels like a line too far, Z-A has no such problem.
- **Palette:** field `#05080a`, muck `#241a12`, fur `#89613c → #bb9467`, lamp `#ffca8a`, accent `#46e8ff`.

### 5.3 Z-A spec (alternate)

- **Question:** "Is she thawing right now?"
- **Layers:** ice block with a melted channel, pup's head emerging, water sheet running down, 3–4 sharp droplets frozen mid-air, warm lamp from the left, cyan internal glow.
- **Copy:** `SHE'S STILL WET` (white) · `FOUND IN ICE` (cyan).
- **Note:** "wet" is literally true of the specimen as it came out of the muck; no false claim.

### 5.4 Copy candidates (char counts, ≤ 4 words)

| Copy | Chars | Reads as |
|---|---|---|
| THEY FOUND THIS / IN THE MUD | 15 + 10 | discovery, FOMO |
| SHE'S STILL WET / FOUND IN ICE | 15 + 12 | contradiction |
| SOMETHING IS / STILL INSIDE | 13 + 13 | strongest, vaguest — needs the video to pay it |
| 57,000 YEARS / AND STILL SOFT | 12 + 15 | scale + contradiction, but reveals the answer |

---

## 6. Monarch Cam — The Egg Clock

### 6.1 Concept table

| ID | Concept | Question it plants | Q | L | A | U | T | S | D | Total |
|---|---|---|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|---|
| E-A | **Soft egg**: a shell-less egg sagging under its own weight, membrane sheen, crystals only starting on one side | "Why is the egg soft?" | 5 | 5 | 5 | 4 | 5 | 5 | 4 | **33** |
| E-B | **Bone lattice macro**: cracked shell edge revealing a bone-like strut structure | "Is the shell made of bone?" | 5 | 3 | 5 | 4 | 3 | 4 | 4 | 28 |
| E-C | Egg inside the gland with a visible **countdown ring** of 20 segments | "Why only 20 hours?" | 3 | 4 | 3 | 2 | 5 | 5 | 3 | 25 |
| E-D | "Not an egg yet" (current v2), half-shelled egg | "Then what is it?" | 3 | 4 | 3 | 2 | 4 | 5 | 3 | 24 |
| E-E | One egg in the tube plus the next yolk queued behind it | "How many are inside her?" | 4 | 3 | 4 | 4 | 4 | 4 | 4 | 27 |
| E-F | 25-hour clock ring around a complete egg | "Why 25 hours?" | 2 | 4 | 1 | 1 | 5 | 5 | 2 | 20 ✗ |
| E-G | Hand in a glove holding the soft egg | "Why is the egg soft?" | 5 | 5 | 5 | 4 | 5 | 5 | 3 | **33** |

**Recommended: E-A as primary (no hand), E-G as the A/B alternate (hand, only with your approval).** Same anomaly, two brand languages: E-A is Monarch Cam (studio object), E-G is discovery-channel realism.

### 6.2 E-A spec (primary)

- **Question:** "Why is the egg soft?"
- **Layers:** (1) matte black surface with a faint blueprint grid, (2) shell-less egg, membrane taut and wet, visibly **sagging** at the bottom, warm yolk glow through the membrane, (3) one side crusted with fine white calcium that stops mid-way, (4) two or three crystal flecks suspended, (5) thin cyan rim light, single warm key.
- **The sag is the whole trick.** A perfectly oval object reads as an egg; a sagging one reads as wrong.
- **Copy:** `IT HAS NO SHELL` (white) · `YET` (cyan, huge) — the "yet" is the question.
- **Palette:** field `#05080a`, membrane `#f3d9c0`, yolk `#ffab5e`, shell crust `#ffffff`, accent `#46e8ff`.

### 6.3 E-G spec (alternate, needs approval)

- Same egg, resting in a nitrile-gloved palm, dark background, sharp side light, no face, no arm, only hand and egg.
- **Copy:** `WHY IS IT SOFT?` (white) · `HOUR 6 OF 25` (cyan).
- Brand risk: Monarch Cam has no humans in frame so far. Approve or drop.

### 6.4 Copy candidates

| Copy | Chars | Reads as |
|---|---|---|
| IT HAS NO SHELL / YET | 16 + 3 | cleanest contradiction |
| THIS ISN'T / AN EGG YET | 11 + 11 | direct |
| WHY IS IT SOFT? / HOUR 6 OF 25 | 15 + 13 | question + timer |
| SHE BUILDS IT / FROM BONE | 14 + 10 | ties to the twist |

---

## 7. Test protocol (in-sandbox, then owner-side)

**In-sandbox, every candidate:**
1. Render at 108 Copies×1920, export JPG q95 < 2 MB + PNG master.
2. Measure luma / saturation / edge / contrast with `thumbnail-audit.py`; compare against the genre envelope in §2.
3. 168×94 downscale, 4× nearest upscale, inspect side by side with three competitor thumbnails from the same keyword.
4. 40 px width squint test — if the anomaly disappears, the composition is wrong.
5. Text contrast: measure the mean luminance inside the text box vs the surrounding field; require ≥ 4.5:1 equivalent.

**Owner-side, before publish:**
6. Show a person the thumbnail for 3 s, then ask: "what did you want to know?" Write their exact words. Pass = same family as G1.
7. Show a 3×3 grid: our thumb + 8 competitors, 1 s exposure, ask which one they would open.

---

## 8. Iteration rules

- One variable per 48 hours. Order: text verb → occlusion amount → accent colour → subject crop.
- Log every change with the measured metrics, so the channel learns its own CTR curve.
- If CTR is below 4% at 48 h with impressions, the concept is wrong, not the font.

---

## 9. Kill list

No red circles. No arrows unless the object is genuinely ambiguous. No fake gore, wounds or decay bait. No "you won't believe". No more than 5 words. No stock human faces. No two unrelated images composited. No claim of real footage over a reconstruction. No age or answer printed on the image when the age is the answer.

---

## 10. Production spec

| Item | Value |
|---|---|
| Canvas | 1080 × 1920 (9:16) |
| Safe zone | bottom 230 px, top 120 px, right 170 px kept free of text |
| Main line | ≥ 130 px cap height, DejaVu Sans Bold in-sandbox / Montserrat ExtraBold final |
| Outline | 4–6 px black, tight letter spacing 6–10 px |
| Accent | one colour only: `#46e8ff` |
| Caption bar | rgba(0,0,0,0.6) behind any small line |
| Export | `-FINAL-UPLOAD.jpg` q95 < 2 MB + `-MASTER-1080x1920.png` |
| Disclosure | any reconstruction frame stays unlabelled on the image, labelled in the video and description |

---

## 11. What I need from you (three decisions)

1. **Zhùr:** Z-B (gloved hand, discovery) or Z-A (thawing pup, no hand)? My call: **Z-B** for FOMO, **Z-A** if you want zero reconstruction risk.
2. **Egg:** E-A (soft egg, studio) or E-G (soft egg in a gloved hand)? My call: **E-A**.
3. **Copy:** approve the recommended lines, or swap from the candidate tables.

Say the three, and I build exactly those, measure them, run the 168×94 and 40 px tests, and upload the JPGs to the two `05 - Thumbnail & Packaging` folders.
