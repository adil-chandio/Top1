# S2 — competitor forensics on real transcripts

Two of the seven breakouts were captured through a rotating public proxy and torn down.
Every number below comes from the transcript, not from an estimate.

| | Fossil Fruw (90x) | One Wild Story (43x) |
|---|---:|---:|
| length (s) | 531.2 | 57.8 |
| words | 1964 | 163 |
| words per minute | 221.8 | 169.2 |
| avg sentence length | 19.84 | 13.58 |
| first sentence type | question | number_claim |
| number in 0-5s | True | True |
| first 'you' at (s) | 0.0 | 0.0 |
| gap words first 30s | 4 | 4 |
| twist position | 47% | 48% |
| loop overlap | 0.0 | 0.0 |
| superlatives | 8 | 0 |
| fixes | 3 | 1 |

## What each one gets wrong

**Fossil Fruw · 90x** — TzseCHs__U4
- ending does not return to the opening: no loop for a second view
- superlative stacking: opens a gap but supplies no content
- 221.8 wpm: past the point where a viewer can absorb; check the read

**One Wild Story · 43x** — SOJ_TGbQ194
- ending does not return to the opening: no loop for a second view

## What we take

- second-person from the first second (One Wild Story opens on 'If you were frozen', we open on the viewer)
- a number inside 0-5 s, both of them do it
- a corrective turn near the midpoint, not at the end
- what neither does: **return to the opening line** — loop overlap 0.00 on both. That is the gap.

Source: `sovereign/data/captures/*.transcript.json` (captured via public proxy, auto-captions). Torn down by `teardown.py`.
