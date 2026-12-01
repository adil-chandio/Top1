# S3 — the idea, the title, the thumbnail (from real competitor numbers)

S2 tore down four of the seven breakouts. Everything below is chosen because a number in
those teardowns says so, not because it sounds good.

## What the cohort actually does

| video | length | wpm | avg sentence | twist | loop overlap | superlatives | fixes |
|---|---:|---:|---:|---:|---:|---:|---:|
| 6j49ir8Ey00 | 740s | 180 | 15.6 | 45% | 0.00 | 9 | 4 |
| TzseCHs__U4 | 531s | 222 | 19.8 | 47% | 0.00 | 8 | 3 |
| SOJ_TGbQ194 | 58s | 169 | 13.6 | 48% | 0.00 | 0 | 1 |
| _br6V5BCreI | 44s | 172 | 11.6 | none | 0.00 | 1 | 4 |

**The one number they all share: loop overlap 0.00.** Four videos, four different channels,
none of them returns to its opening line. That is the only gap that is both universal and free to close.

## The idea

**Her last meal was still inside her.** A 57,000-year-old wolf pup in Yukon permafrost, and the
stomach still holds what she ate — which says something about the land that no one expected.

Close on the same image the video opens with: the mud. Loop overlap target 1.00, against a cohort
average of 0.00.

## Title candidates (measured)

| # | title | curiosity | novelty vs cohort | verdict |
|---|---|---:|---:|---|
| A | Her Last Meal Was Still Inside Her After 57,000 Years | 0.28 OPTIMAL | 0.69 DISTINCT | passes both gates |
| B | This Wolf Ate Salmon in a Place With No River | 0.15 OPTIMAL | 0.90 DISTINCT | passes both gates |

Both sit inside the 0.05-0.30 curiosity band and clear the 0.65 novelty gate.
B is the more novel; A is the more concrete. The thumbnail decides which one.

## Thumbnail direction

- three words only: **`STILL INSIDE HER`**
- the object is the pup's head coming out of mud, ice crystals on the fur, nothing else in frame
- no arrows, no circles, no red, no face
- the 16:9 companion is built separately, never a crop of the 9:16 master

## Why not the obvious options

| option | why it loses |
|---|---|
| 'scary prehistoric animals' listicle | two of the seven breakouts already own it; novelty 0.10 vs cohort1 |
| 'frozen for 100 years' hypothetical | that is One Wild Story's line, and it is theirs |
| superlative stacking | the 90x video carries 8 superlatives and still needs 3 fixes; it wins on volume, not craft |

Sources: `sovereign/data/captures/*.transcript.json` (real auto-captions via proxy),
`sovereign/data/ingest-extinct-life-20261201.json`, `s1-market.md`. Curiosity by `curiosity.py`,
novelty by `novelty.py`, teardowns by `teardown.py`.
