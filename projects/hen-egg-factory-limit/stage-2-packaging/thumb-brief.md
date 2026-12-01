# Thumbnail brief - The Egg Clock (Monarch Cam, 9:16)

## Evidence base
`projects/_shared/thumbnail-audit-2026-11-25.md`. Egg-keyword Shorts in the audit are dominated by people, cooking and challenge content; the two anatomy entries that do win (16.5M, 14.6M) win with a single organ mass and a hard cutaway. That set the decision: one egg, one chamber, no diagram, no chicken, no human.

## Locked design
- Subject: one white egg, lit warm, ~35% of frame width, upper-middle
- Surround: cyan cutaway rings of the shell gland, symbolic not anatomical
- Motion cue: calcium crystals settling onto the shell, one cyan particle trail
- Text: `25` white / `HOURS` cyan, top band, cyan rule
- Field: near-black slate with a faint blueprint grid

## Accuracy note
The rings are a **symbol for the shell gland, not a diagram of it**. The gland is a sac; concentric rings are a design device. Nothing in the video or the thumbnail labels the rings as anatomy, and the description already says the cutaway is a simplified model.

## Measured result
| Metric | Ours | Competitor median | Verdict |
|---|---|---|---|
| Luma mean | 76.1 | 69.5 | slightly brighter than median, good for a feed of eggs |
| Saturation | 113.4 | 82.9 | above median, inside the range of the niche's winners |
| Edge density | 374.8 | 391.8 | at median - clean, no clutter |
| Contrast p90-p10 | 174 | 146 | above median - egg pops |

168x94 test: egg and `25` both read. Passed.

## Files
- `thumb-egg-9x16-final.png` (1080x1920) - locked
- `thumb-egg-9x16-v1.png` - clean plate without text

## Residual risk
At feed size the ring glow competes slightly with the egg's warm side. If CTR is weak after 48 hours, the first change is to dim the rings 20%, not to add text.
