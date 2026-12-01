# 12 — V4 "Invincible": realism, feel, and a number that cannot be argued with

V3 (TABAHI) fixed the *shape* of a film: hook inside 3 s, no dead second, no clone, a
render contract, a genome. A plan could pass 54/54 and still ship a wax doll holding a
toy stick — and it did. V4 adds the two things that were never gated, and one honest
number.

---

## The research, shortened

Across VFX write-ups on why CGI portraits fail, the same four causes repeat, and none of
them is polygon count:

1. **Light behaviour, not detail density.** Skin fails when subsurface scattering is
   uniform and when there is one specular lobe instead of two — one broad for moisture,
   one tight for oil. A single lobe is the "wax" look.
   ([marcomori.net](https://www.marcomori.net/blog/how-are-hyperrealistic-cgi-portraits-made))
2. **Eyes outrank skin.** A portrait with average skin and correct eyes passes; excellent
   skin with dry, perfectly aligned eyes reads as a mannequin.
3. **Hair is noticed subconsciously.** Even hair, wig caps and a hard hairline are
   giveaways at close range; guide-driven grooms with clumping and strays are the fix.
   ([anygen.io](https://www.anygen.io/showcase/realistic-human-3d-model/index.html))
4. **Props fail on wear, not resolution.** A prop with a texture and no wear (edge wear,
   dirt, finger polish) reads as a toy at any texel density.
5. **Temporal tells.** Frame-to-frame flicker in iris pattern, catchlight and pupil shape
   destroys a face faster than any still-frame flaw.
   ([picassoia](https://blog.picassoia.com/4-reasons-your-ai-video-looks-fake))

That last point is why the V4 layer is graded twice: once as a spec (plan) and once as an
implementation (source scan), and again after the render (decoded-MP4 QA).

---

## The two new gates

### Realism (13 laws)
`v4/realism_v4.py` — actor topology is sculpt/scan, never a primitive; subsurface varies
per region; two specular layers; pore displacement, albedo variation and asymmetry; wet
refractive eyes with catchlight and gaze asymmetry; hair at ≥ 80 cards/head with
flyaways; ≥ 52 blendshapes plus ≥ 2 involuntary ticks; every prop at ≥ 512 px/m with
normal + roughness and ≥ 2 wear kinds and a declared real-world size; ground with
roughness variation, normal map and pattern break; every scene's key motivated; grain,
halation and chromatic aberration declared on the render.

### Feel (9 laws)
`v4/feel_v4.py` — the plan must declare a `feel_contract`: an affect curve (tension / awe /
dread / intimacy per beat) with at least two axes moving ≥ 30 points and no beat handing
over with < 8 points of change; ≥ 2 senses per beat; one named visual metaphor per beat,
never repeated; ≥ 3 reference anchors each carrying a *measured* number; no vague
vocabulary; an unbroken attention floor (no 1.2 s without an event); and the
`audience_line` — the sentence the viewer says out loud when it ends.

### Implementation (11 laws)
`v4/world_impl_v4.py` — scans the world and page source for the *machine* behind each
declared law. A declared subsurface-scattering profile that the renderer never
implements is a lie, and this is the gate that catches it. It is a literal regex scan on
purpose: the alternative is trusting a claim.

---

## The level score

| axis | points |
|---|---|
| contract (director_linter, 0 errors) | 10 |
| tabahi (54 plan checks) | 15 |
| realism (spec 13 + implementation 11) | 20 |
| feel (9) | 20 |
| divergence (anti-clone, floor 65 %) | 10 |
| render QA (decoded master) | 25 |

Bands: `INVINCIBLE ≥ 92`, `TABAHI ≥ 88`, `SHIPPABLE ≥ 78`, `TOY ≥ 65`, below that
**DO NOT SHOW**. Any failing hard gate caps the score at 73 and the band at `BLOCKED`, so
an unfinished film can never print a heroic number.

Baselines are measured, not chosen: **amphitheater-v15 = 86** (0 lint errors, 54/54,
loop seam MAE 0.0000/255, −14.7 LUFS, −2.8 dBTP, 26/26 IK), **hour-market-v17 = 84**.

`render_qa` is only filled from a full decode of the master. Until then the score is
labelled *projected* — a projected number is a plan, not evidence.

---

## What this means for the stick

| layer | result |
|---|---|
| director_linter | 0 errors, 0 warnings |
| tabahi | 54/54 |
| realism spec | 13/13 |
| feel | 9/9 |
| implementation | 4/11 |
| **level** | **73.0 — BLOCKED** |

The seven red lines are the build list, and they are the exact reasons the last cut read
as CG: no subsurface scattering, dry eyes, carded hair with no density, no involuntary
face motion, no prop wear pass, a tiled ground with no breakup, and a lens with no grain,
halation or chromatic aberration. Nobody has to argue about "vibe" again — the film
cannot reach 78 until those seven exist in the machine.
