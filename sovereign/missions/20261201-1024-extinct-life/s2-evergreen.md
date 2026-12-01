# S2 evergreen boom — extinct-life

Rule: published more than 365 days ago AND at least 10x its channel's own median.

8 videos qualify.

| outlier | age | views | subs | channel | title |
|---:|---:|---:|---:|---|---|
| 1355.6x | 1060d | 13,146,329 | 51600 | Pawsitive Journeys | The Man Who Dislikes Pets Unexpectedly Rescued a Frozen  |
| 582.9x | 917d | 17,982,419 | 2390000 | Nature Global | FREEING FROZEN FISH! #animals #animalstories #animalresc |
| 489.8x | 744d | 15,449,294 | 85900 | Legend Shorts | Frozen Crocodile in the Middle of a Lake 🐊😲 |
| 386.3x | 615d | 13,664,752 | 853000 | Discovery Dose | The Craziest Thing Found Frozen In Ice 🤯 |
| 267.4x | 714d | 14,369,753 | 2240000 | AnimalLove Life | Rescue a frozen deer found on the road #animalshorts #sh |
| 29.8x | 600d | 6,373,617 | 3110000 | Forrest Galante | 5 More Prehistoric Animals Found Frozen in Ice |
| 20.1x | 955d | 4,291,583 | 3110000 | Forrest Galante | An Ancient Lion Was Found Frozen in Ice |
| 17.2x | 957d | 3,691,543 | 3110000 | Forrest Galante | 5 Prehistoric Animals Found Frozen in Ice |

## How many of them we can already read line by line

4 transcripts captured and torn down: 6j49ir8Ey00, SOJ_TGbQ194, TzseCHs__U4, _br6V5BCreI

Their shared defect: loop overlap 0.00 on every one. See `s2-competitor-teardowns.md`.

## What the eight are actually made of

| lane | videos | combined views | who |
|---|---:|---:|---|
| **documentary** — "found frozen in ice", "ancient lion found frozen" | 5 | 43,470,789 | Discovery Dose, Forrest Galante (3), Legend Shorts |
| **rescue narrative** — "freeing a frozen fish", "rescued a frozen deer" | 3 | 45,498,501 | Pawsitive Journeys, Nature Global, AnimalLove Life |

Both lanes earn. They are not the same business.

**The documentary lane is the one we can enter.** Forrest Galante holds three of
the five, all two to three years old, all still at 17-30x — the format is not
decaying, it is compounding. That is the strongest evidence in this entire pull.

**The rescue lane is closed to us.** Those videos need real footage of a real
rescue. Our rule is original 3D only, and staged footage is on the veto list. Two
of the three also sit at 500x+ on channels under 90 K subs, which is exactly the
kind of number that tempts someone to fake it. We will not.

## Decision this forces

The film already planned (the 57,000-year-old wolf pup, her last meal) sits fully
inside the documentary lane: it is the same shelf as "An Ancient Lion Was Found
Frozen in Ice" (20x, 955 days old) and "5 More Prehistoric Animals Found Frozen in
Ice" (30x, 600 days old). It does not need a rescue, real footage, or a fake.

The one thing it must do that none of them do: **come back to its opening line.**
Loop overlap 1.00 against a cohort of 0.00.

## The eight, torn down line by line

All eight transcripts captured through the proxy pool and measured. Nothing here is estimated.

| outlier | length | words/min | avg sentence | punctuation | twist | **loop** | superlatives |
|---|---:|---:|---:|---|---:|---:|---:|
| 1356x | 601s | 52 | 9.2 | present | 56% | **0.00** | 0 |
| 583x | 23s | 254 | 7.6 | absent | 93% | **0.00** | 1 |
| 490x | 35s | 186 | 6.8 | absent | none | **0.09** | 0 |
| 386x | 30s | 208 | 20.4 | present | 61% | **0.00** | 1 |
| 267x | 59s | 78 | 5.4 | absent | 92% | **0.00** | 0 |
| 30x | 671s | 163 | 14.4 | present | 46% | **0.00** | 12 |
| 20x | 53s | 147 | 6.5 | absent | none | **0.00** | 1 |
| 17x | 662s | 155 | 6.7 | absent | 47% | **0.12** | 8 |

### Three things the table says that opinion could not

**1. Loop overlap is still almost nothing.** Seven of eight sit at 0.00; the best two reach
0.09 and 0.12. Across twelve videos measured today, nobody closes the circle. Our script is at 1.00.

**2. The biggest evergreen outlier is the slowest video in the set.** The 1355x video runs at
52 words per minute over ten minutes — about a third of the pace of the 90x video, and a fifth of
the Shorts. It wins by leaving room, not by filling it. That does not change our 30-second Short,
but it kills the idea that faster is always better.

**3. The 46-93% twist spread is really two formats.** The long documentaries turn at 46-56%;
the Shorts turn at 61-93% or not at all. A single 'twist at 50%' rule would be wrong for half the field.

### A limit we hit and fixed in the tool

Auto-captions for Shorts often carry no punctuation, so sentence splitting produced one enormous
sentence and an average sentence length of 1,711 words. That was a parser artefact, not a fact
about the video. `teardown.py` now detects absent punctuation, falls back to caption lines, and
records `punctuation: absent` in the output so nobody quotes a broken number.

### Proof, live this time

`proof.py` ran on the CI runner against OpenAlex and Crossref, not from cache:
three claims, all resolve to doi:10.1016/j.cub.2020.11.011, no retraction on record,
checked 2026-12-01T13:18Z.
