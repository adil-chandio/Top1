# Tabahi Pier Collapse — compiled film: honest verdict

**What this is:** the first film produced by the new plan → film compiler
(`tools/director-producer-os/compiler/plan_to_film.py`). One command turns
`examples/04-v16-tabahi-pier-collapse-plan.json` into:

- `page_tabahi-pier-v16.html` — a 36 s / 30 fps / 1080-frame 3D scene
- `sound-cues.json` — 13 cues with exact times (riser → vacuum → impact → granular tail)
- `film-manifest.json` — plan sha256 + page sha256 (a receipt, not a quality claim)

## What is actually working

| Layer | Status |
| --- | --- |
| Plan → shot list | 10 shots, lens per shot size (30°/26°/22°/20°/14°/12°/10°), distance solved from shot size, clamped 5–20 m |
| Camera | `createMotionDirector` per shot (crane / pull-out / parallax track / push / dolly-zoom) with a decaying impact shake |
| Lighting | sun key + fill + rim + raking kicker + 2 practical floodlights with volumetric shafts, PMREM sky IBL |
| Set | hero pier with chipped geometry, bolt ring, cables, wet staining, rubble field, survey staff, load-cell dial, ram frame, 3 crew silhouettes, 26-block skyline + crane, 3 fogged blast walls |
| Atmosphere | procedural sky with stratus bands, warm haze, 1400 falling rain segments, dust motes |
| Post | 6-pass chain: bright-pass → 2× separable gaussian bloom → 24-tap god rays → DOF + CA + ACES + teal/warm grade + grain + vignette + screen-space typography with scrim |
| Sound | 13-cue procedural design, loudness-corrected to −14.6 LUFS / −1.2 dBTP (pass) |
| Typography | canvas overlay in the post pass, 1080×1920 authored, lower-third safe area, never leaves frame |

## What is NOT at "tabahai" level — no spin

1. **The hero is still a primitive.** Chipped box + bolt ring is not a sculpted pier. No
   modelled spalling, no exposed aggregate at close range, no water interaction.
2. **Close-ups are texture studies.** A 14° lens 13 m from a 2.4 m column fills 75 % of the
   frame with one surface. That's correct optics and wrong art: the plan asks for a CU of a
   0.03 m crack, and a 0.03 m crack cannot carry a CU without a macro prop and a lighting gag.
3. **Coverage is mechanical, not directed.** Shot size → distance is a camera department
   calculation. A director chooses the frame for a reason (isolation, scale, dread). That
   decision layer does not exist yet.
4. **No characters with performance.** Three capsule silhouettes are scale references, not
   people in a story.
5. **The sound is designed but not mixed to picture.** Cues land on the timeline; there is no
   per-frame automation, no ducking under narration, no reverb-matched space.

## The single next build (in order)

1. **Hero asset pass** — real spalled geometry (boolean-chipped column, exposed rebar cage,
   bolt flanges, waterline stain), 1k maps, and a macro prop for the crack (glowing fracture
   with embers and heat shimmer) so CU shots have something to look at.
2. **Shot-intent layer in the plan** — each shot declares *why* it exists (`scale`, `dread`,
   `information`, `release`) and the compiler picks framing/move/lighting from that, not from
   shot size alone.
3. **Character pass** — 2 rigged workers with 3 poses each, backlit, for scale + peril.
4. **Mix to picture** — per-frame automation curves from `sound-cues.json` (riser pitch,
   vacuum duck depth, impact tail), narration ducking, convolution space matched to the set.

Until 1–4 are done, this film is a **working pipeline at ~5/10 on the target look**, and I will
not call it tabahai.
