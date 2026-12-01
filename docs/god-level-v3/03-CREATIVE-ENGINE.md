# God Level V3 — 03 · The creative engine, and the first plan that passes it

`02` gave the director a gate. A gate only prevents failure; it does not create.
This is the other half: the grammar the director now *builds* with, and the first
film planned entirely inside it.

## 1. The grammar: metaphor → physical rule → second-by-second ledger

1. **A metaphor must be photographable.** Not a theme ("greed", "time"), an *image*
   with a physical rule an audience can verify in one frame.
   `every promise has the weight of a stone, and the body pays the bill`.
2. **The rule must be visible in the first 2.6 seconds**, as an **action**, never a
   title card. *A grey stone falls out of empty air and cracks a wooden table.*
3. **The rule must be violated, then restored.** He tries to put a stone down; it
   floats back and locks in. The world has laws — that is why it reads as real
   instead of decorative.
4. **Every second is audited.** 56 checks, six blocks, no dead second: if a second
   has no image change, no sound event, no physical state change, the thumb moves.

## 2. The film: *The Weight of a Promise* (36.0 s, 14 shots, 30 fps)

| | |
|---|---|
| Hook | curiosity gap, 2.6 s, first frame is a stone cracking a table |
| Metaphor | every promise has the weight of a stone |
| Hero prop | the stone — six declared states: airborne → cracked table → on his back → lowered → floating back → ash |
| Payoff | 28.2 s (78 % of runtime) — the mountain becomes ash the moment he says the true sentence |
| Loop | the last 1.6 s is the opening stone falling again, same pitch, same frame |
| Silence | one designed vacuum, 300 ms, immediately before the truth |
| Body | 2 rigged actors, subsurface skin, corneal refraction, hair cards, 52 blendshapes each |
| Render | FXAA, PCFSoft + contact shadows, AgX, sRGB piecewise, sodium-studio environment, 1080×1920 |
| DNA | slate/ash + one sodium orange; 35/50/85 mm; stone, wet lino, ash, wool; no music, only foley and the vacuum |

**Event ledger: 90 declared events across 36 seconds** — an average of 2.5 per
second, longest gap 0.8 s, and the hero stone changes state every ≤ 6 s.

## 3. The result

```
$ python3 tools/director-producer-os/validators/tabahi_linter.py \
      projects/weight-of-a-promise-v3/director-plan.json

OK  psychology_v3.retention   14/14
OK  cinema_density            7/7
OK  physical_v3.render_contract 7/7
OK  physical_v3.assets       21/21
OK  physical_v3.layout        3/3
OK  creative_dna              4/4
TOTAL 56/56 checks passed — PASS
```

The shipped V15 plan scores **13/29** on the older gate and would score lower now.
Same studio, same code — the difference is that every decision is made on purpose
and written down before a frame exists.

## 4. What changed in the system

- `v3/cinema_density.py` — the no-dead-second law (new).
- `v3/psychology_v3.py`, `v3/physical_v3.py`, `v3/creative_dna.py` — as in `02`.
- `validators/tabahi_linter.py` — now runs six blocks.
- `tests/test_tabahi_v3.py` — 20 tests, all passing.
- `projects/weight-of-a-promise-v3/director-plan.json` — the first plan at 56/56.

## 5. Honest limit

A passing plan is not a good film. It is a film that has **not skipped a decision**.
The next failure mode is execution: the render contract in this plan (FXAA, contact
shadows, AgX, micro-detail maps) is not yet wired into any page — that is the next
build, and it is the difference between a plan at this level and a *picture* at
this level.
