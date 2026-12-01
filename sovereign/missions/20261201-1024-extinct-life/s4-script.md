# S4 — the script (Short, 9:16, loopable)

Title A: **Her Last Meal Was Still Inside Her After 57,000 Years**
Runtime target: 28.9 s at 170 wpm · measured 164 wpm at 30 s · 82 words · longest sentence 10 words

## Narration (this is the whole read, nothing else is spoken)

```
You are looking at a 57,000-year-old meal.
She died with it still inside her.
A miner found her melting out of Yukon mud.
Fur, lips, stomach. All intact.
Then isotopes answered a question nobody asked.
She had been eating fish.
Fish, in what is frozen tundra now.
So a river ran here, and she knew where.
But the body was never the discovery.
The land she lived on is the part that vanished.
You are looking at a 57,000-year-old meal.
```

## Cues

| # | in | line | visual | sound |
|---:|---:|---|---|---|
| 1 | 0.0 | You are looking at a 57,000-year-old meal. | `[3D_CUE]` macro: ice crystals on fur, mud peeling away, nothing else in frame | `[SFX_CUE]` single low ice crack |
| 2 | 3.0 | She died with it still inside her. | `[3D_CUE]` camera tilts down the flank to the belly, skin still closed | silence |
| 3 | 5.5 | A miner found her melting out of Yukon mud. | `[3D_CUE]` wide: thaw slump, a shovel, scale of the pit | distant water drip |
| 4 | 8.5 | Fur, lips, stomach. All intact. | `[3D_CUE]` three-beat macro cut, one second each | three soft clicks, on the beat |
| 5 | 11.0 | Then isotopes answered a question nobody asked. | `[3D_CUE]` the specimen replaced by its isotope plot, drawn in the same mud colour | rising tone, cut off |
| 6 | 13.5 | She had been eating fish. | `[3D_CUE]` a single fish bone, rotating, lit like a relic | drop to quiet |
| 7 | 16.0 | Fish, in what is frozen tundra now. | `[3D_CUE]` pull back: tundra to the horizon, no water anywhere | wind, no music |
| 8 | 18.5 | So a river ran here, and she knew where. | `[3D_CUE]` the tundra floods with a ghost river, semi-transparent, one pass | water, low |
| 9 | 21.5 | But the body was never the discovery. | `[TWIST_BEAT]` the ghost river drains away, leaving the pit empty | full stop, no reverb |
| 10 | 24.0 | The land she lived on is the part that vanished. | `[3D_CUE]` the pit again, larger, in the same framing as beat 3 | silence |
| 11 | 27.0 | You are looking at a 57,000-year-old meal. | `[3D_CUE]` **frame-identical to beat 1** | the same ice crack, tail only |

Frame 0 and the final frame are the same image. That is what makes the loop work, and it is why
the last line is the first line.

## Gates, measured

| gate | required | measured |
|---|---|---|
| runtime | 25-35 s | 30.0 s |
| words | 70-85 | 82 |
| sentence length | max 12 words | 10 |
| number in first 5 s | yes | yes, 0.0 s |
| second person by 15 s | yes | yes, 0.0 s |
| gap words in first 30 s | at least 2 | 4 |
| twist position | 45-75% | 72% |
| loop overlap | high | **1.00** (cohort: 0.00 on all four) |
| superlatives | none | 0 |
| title | 10 words / 56 chars | 9 / 53 |

`teardown.py` on this script: **FIXES none — clean on every rule.**

## Proof table

| claim | source | verdict |
|---|---|---|
| about 57,000 years old | doi:10.1016/j.cub.2020.11.011 | resolves, no retraction on record |
| found by a miner in permafrost near Dawson City, 2016 | same | resolves |
| isotopes show aquatic diet, including fish | same | resolves |

Checked 2026-12-01. Re-run `proof.py` without `--offline` on the runner before publishing;
the retraction status is a snapshot, not a guarantee.

## What is deliberately not in it

- no "scary", no "shocking", no superlative: the 90x competitor carries 8 and still needs 3 fixes
- no list of animals: two of the seven breakouts already own that shelf
- no subscribe line, spoken or on screen
- no re-used phrasing from any cohort video; this text is ours
