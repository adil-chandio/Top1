# God Level V3 — 02 · The Director Upgrade (TABAHI gate)

**What changed:** the Director OS could always plan a *technically correct* film.
It had no model of whether a human keeps watching, whether the frame reads as a
photograph, or whether this film is distinguishable from the last one. It now has
one, and it is enforced before a single frame is rendered.

```bash
python3 tools/director-producer-os/validators/tabahi_linter.py projects/<slug>/director-plan.json
```

---

## 1. The evidence the thresholds come from

| Decision | Threshold in the gate | Why (measured, not taste) |
|---|---|---|
| Hook window | ≤ 3.0 s, first frame must be an **action** | 50–65 % of short-form viewers leave before second 4; a title card in that window is the most expensive mistake in vertical video; intro retention > 70 % is the healthy band |
| Hook archetype | one of curiosity gap / bold claim / social proof / pattern interrupt / open loop | these five cover essentially every high-retention opening; an undeclared archetype is an accidental one |
| Cut cadence | mean shot ≤ 3.6 s, no shot > 6.0 s | benchmark explainer channels cut every 2.5–3.5 s |
| Re-hook cadence | ≤ 15 s gaps | micro-hooks / open loops every 10–15 s are what flatten the mid-roll slope |
| Open loops | all closed, ≤ 3 held at once | stacking unresolved loops causes fatigue and depresses completion |
| On-screen text | ≥ 30 changes/minute | measured benchmark range is 40–55/min; ours implied zero |
| Payoff | must land in 62–92 % of runtime | earlier = no investment, later = the audience is gone |
| Loop | last beat must resolve into the first image | the rewatch is the algorithm's strongest signal |
| Dead air | no accidental silence > 0.3 s | > 0.3 s reads as a stall |

## 2. What the gate caught in our own work

Run against the film we actually shipped — `projects/log-kya-kahenge-amphitheater/director-plan.json`:

**13 / 29 checks passed. BLOCKED.**

| Block | Result | The specific defects |
|---|---|---|
| psychology_v3.retention | 8/14 | longest shot **7.67 s**; **5 open loops, none closed**; payoff at **96 %** of runtime (after the exit); **0 declared text changes/min**; last beat never resolves into the first image |
| physical_v3.render_contract | 1/7 | no anti-aliasing, no soft shadow, **no contact shadows**, no tone curve, no encode, no environment — the exact five causes of the toy read documented in `01-THE-TOY-DIAGNOSIS.md` |
| physical_v3.assets | 0/1 | **no cast declared at all** — the plan has no body contract: no rig, no textures, no subsurface, no eye refraction, no hair cards, no blendshapes |
| physical_v3.layout | 3/3 | clean (the only block the old plan survives) |
| creative_dna | 2/4 | **texture and type axes never declared**; no signature frame; metaphor not stated as a physical image |

That is the answer to "our director isn't planning at that level": it was making
**13 of 29 decisions**. The other 16 were being made by accident, by default
values, or by whoever wrote the last film.

## 3. What the gate does and does not do

**Does:** stop the known failures from shipping. It cannot make a film good, but it
can refuse a film that is structurally unwatchable (no hook, payoff after the exit),
physically broken (floating props, interpenetration, camera inside geometry) or
visually 2010 (no AA, hard shadows, plateaued curve, plastic materials).

**Does not:** judge taste. A plan can pass 29/29 and still be dull. That is what
the *creative* layer is for — the metaphor, the signature frame, the DNA — and it
is why those are declarations with a minimum standard, not checkboxes.

## 4. Files

- `tools/director-producer-os/v3/psychology_v3.py` — attention audit
- `tools/director-producer-os/v3/physical_v3.py` — render contract, asset contract, layout
- `tools/director-producer-os/v3/creative_dna.py` — 8-axis genome, divergence, anti-clone floor
- `tools/director-producer-os/validators/tabahi_linter.py` — the CLI gate
- `tools/director-producer-os/tests/test_tabahi_v3.py` — 16 tests, all passing
- `tools/director-producer-os/SKILL.md` — wired into the mandatory 10-step workflow

## 5. Next

Write the plan for the next film so that it passes **29/29** — on paper, before any
asset, camera or audio work. That is the proof the director can plan at the level,
not just be told about it.
