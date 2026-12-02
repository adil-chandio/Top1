# God Level V3 — 01 · The Toy Diagnosis

**Method:** the current master was rendered frame-exact in the sandbox
(SwiftShader WebGL2, `renderFramePNG`, 1080×1920) and inspected at full size,
then the code path that produced it was read line by line.
Evidence frames: `evidence/v17_frame_0120_character.png`, `evidence/v17_frame_0900_dawn.png`.

This is not an opinion document. Every claim below is either visible in those
frames or is a line of shipped code quoted with its file.

---

## 1. What is actually on screen

### Frame 120 — "ONE HOUR / ON THE SHELF"

Visible, in the order a viewer notices:

1. **A mannequin.** Low-poly, untextured skin, hair is a black helmet with a hard
   edge, hands are mittens, the jacket has no folds, no seams, no stitching, no
   fabric weight. There is no skin shading break at the knuckles, no wetness in
   the eyes, no specular on the lower lip. It reads as a *character select
   screen*, not a person.
2. **No contact.** He stands on the floor and casts **no visible shadow**. No
   contact darkening at the feet. He floats.
3. **A warehouse of clones.** Every jar is the same mesh, same colour, same
   white specular blob, identical spacing. Nine rows of copy-paste.
4. **Staircase edges.** The shelf uprights, the jar rims and the type are all
   aliased. Zoom to 100 % and the "ON THE SHELF" line is a saw.
5. **Grey flat light.** Cyan-grey ambient, one overhead streak, no warm/cool
   separation, no falloff on the floor, no bounce, no shadow under the shelving.
6. **A void.** Behind the shelf: pure black with two cyan lens streaks.
7. **Template type.** Bold sans + drop shadow, sub-line in orange with a heavy
   halo — the visual language of a CapCut preset, not of Fern or Magnates.

### Frame 900 — the dawn beat

The "dawn beam" is a **grey smudge**. There is no volumetric scattering, no warm
key, no dust, no rim on the jar, no contact shadow under it — the hero object
floats in a featureless grey gradient. The shelf is a smear of chromatic
aberration. The lower third is a caption in an italic serif with a drop shadow.

**Verdict:** the composition is correct. The *rendering and the assets* are not.

---

## 2. Why — the five code-level causes

### Cause 1 · There is no anti-aliasing anywhere in the chain

```js
// projects/hour-market-v17/page_hourmarket.html:56
antialias: false,
```
```js
// tools/monarch-v6-imax-sdk/core/god_v2_postfx_sdk.js:205  (makeSceneRT)
return new THREE.WebGLRenderTarget(width, height, { ... });   // samples: 0
```
`grep -c "FXAA\|SMAA" god_v2_postfx_sdk.js` → **0**.
The composer renders the scene into single-sampled targets and there is no
post-AA stage, so nothing ever filters an edge. Every high-contrast silhouette in
the film — shelf uprights, jar necks, glyphs — is a staircase.

### Cause 2 · Shadows are one unfiltered tap, and props have no contact

```js
// page_hourmarket.html:66
renderer.shadowMap.type = THREE.BasicShadowMap;
```
`BasicShadowMap` is a hard depth compare. No PCF, no soft radius, so shadow edges
alias and crawl frame to frame (this is the "glitch" the brief keeps naming).
Worse: nothing provides *contact* darkening, so a jar or a body meeting the floor
has no anchor. Objects read as composited, not present.

### Cause 3 · The tone curve is not a film curve

The final pass does:

```glsl
// god_v2_postfx_sdk.js  (pass 4)
vec3 mapped  = acesFilm(colLin * uExposure);            // Narkowicz ACES fit
vec3 outSrgb = pow(max(mapped, vec3(0.0)), vec3(1.0/2.2));
```

Two issues. The Narkowicz fit has **no white point** — values above ~1.0 plateau
to white, so highlight detail is destroyed rather than rolled off. And encoding
with `pow(1/2.2)` instead of the sRGB piecewise curve lifts the shadows and drags
the midtones, which is why the whole film sits in a flat grey band with no true
black and no roll-off. **AgX + sRGB piecewise is the fix.**

Note, correctly: `renderer.toneMapping = NoToneMapping` and
`outputColorSpace = LinearSRGBColorSpace` are **right** for this architecture —
the composer owns the transform. They are not the bug, and "fixing" them would
double-transform the image.

### Cause 4 · Nothing has a surface

```js
// film_hourmarket_world.js — material census
MeshPhysicalMaterial ×4, MeshStandardMaterial ×2, MeshBasicMaterial ×4
```
Four physical materials for a whole film, each with **one uniform roughness
value and no maps**: no normal, no roughness variation, no AO, no dirt. A uniform
roughness is the strongest CG tell there is — real surfaces break the specular up.
That is why the jars are all one white blob and the jacket reads as painted.

### Cause 5 · The light never describes the room

One key + a cyan fill + bloom. There is no environment contribution to the floor,
no bounce, no area light with real size, so nothing in the frame says how far away
anything is. Depth cues are carried entirely by perspective.

---

## 3. The fix, ranked by visible impact per unit of work

| # | Fix | Code | Why it changes everything |
|---|---|---|---|
| 1 | **Contact shadows + soft shadows** | `PCFSoftShadowMap`, `shadow.radius`, + `createContactShadow()` decal under every prop | kills "floating/pasted" instantly; the single biggest realism jump |
| 2 | **Anti-aliasing** | `createFXAAPass()` over the composer output (or MSAA targets) | removes the staircase that makes it read as a game viewport |
| 3 | **Film tone curve** | AgX + sRGB piecewise in pass 4 | real blacks, roll-off, colour that doesn't go garish |
| 4 | **Surface variation** | `createMicroDetailMaps()` — normal + roughness + cavity on every material | plastic → material. Fabric, brass, glass, skin all start behaving |
| 5 | **Environment + area key** | `createStudioEnvironment()` + `createAreaLightRig()` | metal finally reflects something; metal reads as metal |
| 6 | **The body** | real rigged human GLB with 52 ARKit blendshapes, hair cards, eye refraction, skin SSS | the mannequin is the only thing an audience consciously judges |
| 7 | **Variety** | instance-level colour/rotation/scale/roughness jitter | nine identical rows read as a texture, not a place |

## 4. Where the "toy" comes from, in one sentence

The film is lit and shaded like a **viewport**, not like a **camera**: no contact
shadows, no anti-aliasing, no film curve, no surface detail, no environment — and
the one asset the audience looks at hardest, the human, is a mannequin.

## 5. What V3 changes in the repo

- `tools/monarch-v6-imax-sdk/core/photoreal_v3_sdk.js` — the renderer contract,
  studio environment, area-light rig, procedural micro-detail maps, a measured
  material library, an FXAA pass, contact shadows, and `scoreToySignature()`.
- Nothing is wired into a shipped page yet. Wiring changes what the frames look
  like, so it lands only on instruction.

## 6. Measurement caveat (honest)

`scoreToySignature()` was run on four real frames. It passes 3/4 — because grain
inflates Laplacian "detail" and because a single frame cannot see material
variety or contact. **Pixel statistics cannot certify "cinema".** The gates in
the module are a floor (they catch the NoToneMapping/LinearSRGB class of error),
not proof. The real test is the eye, on a frame, which is why the evidence frames
are committed here.
