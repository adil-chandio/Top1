# God Level V3 — 04 · The render contract, wired (and measured)

`03` planned it. This wires it into the actual composer and proves it on a real
frame. Still no film: one frame, before and after.

## What went into the engine (all opt-in, `?v3=1`)

| Change | Where | Why |
|---|---|---|
| **FXAA stage** | `god_v2_postfx_sdk.js` — final pass now renders into an `rtScreen` target, then a fullscreen FXAA pass to the canvas | the composer had **no AA stage at all**; every silhouette was a staircase |
| **AgX view transform** | same file, verbatim port of three r174's `AgXToneMapping` (Rec.2020 inset/outset + 2.2 linearisation) | the Narkowicz ACES fit has no white point: highlights plateau to flat white |
| **sRGB piecewise encode** | replaces `pow(1/2.2)` | the gamma-2.2 shortcut lifts shadows and drifts midtones |
| **PCFSoftShadowMap** | `page_hourmarket.html` | `BasicShadowMap` is one unfiltered tap; shadow edges alias and crawl |
| **Environment intensity 0.42 → 1.0** | page | metal with a weak environment draws flat |

Two traps hit and fixed on the way:

1. **Double transform.** Setting `renderer.toneMapping = AgX` tone-mapped the
   *scene* into the half-float targets, and then the final pass tone-mapped again —
   the frame came out milky. The renderer stays linear (`NoToneMapping`,
   `LinearSRGBColorSpace`); the composer owns the only view transform.
2. **A hand-rolled AgX fit is not AgX.** The first version skipped the Rec.2020
   gamut round-trip and the final 2.2 linearisation, so everything lifted into grey
   mush. The shipped version is three's implementation, line for line.

## Measured, frame 120, same page, same frame number

| metric | off (shipped) | on (V3) | note |
|---|---|---|---|
| blown highlights | 0.55 % | **0.33 %** | highlight roll-off instead of clipping |
| crushed shadows | 0.00 % | 0.01 % | blacks held, not lifted |
| detail energy | 5.467 | **3.842** | lower *because* FXAA removed the aliasing energy — the "detail" was staircases and grain |
| hue entropy | 3.63 bits | 3.43 | palette held |
| saturation | 0.273 | **0.182** | filmic, not neon |

**Regression check:** the `?v3=0` path renders byte-identically to the previous
baseline (0.55 / 0.00 / 5.467 / 3.63 / 0.273). The shipped master path is untouched.

Evidence: `evidence/v3_off_frame_0120.png` vs `evidence/v3_on_frame_0120.png`.

## What this does and does not fix

**Fixed at the pixel level:** staircase edges, plateaued highlights, drifting
midtones, hard shadow aliasing, a dead environment.

**Not fixed, and now the visible ceiling:** the mannequin body, the flat materials
(uniform roughness, no normal/roughness maps on the props) and the missing contact
shadows — the jar and the character still float. Those are asset work, not shader
work, and they are the next build.
