# Reference 14 — V16.2 Motion, Sound & Measured Media (`sound_design_v16.py` / `motion_director_v16.js` / `media_receipts.py`)

> **What this reference answers.** "Sound design nahi hai, camera motion nahi hai, sirf boxes hain."
> Correct on all three counts — the repo could *plan* those things in prose but had no code that
> produced them. This is the code, and the measurements it produced on the first real end-to-end slice.

---

## 1. Camera motion is now a vocabulary, not a lerp — `core/motion_director_v16.js`

12 named moves. Every move starts and ends at rest (cut-safe), and returns an exact camera state for any
time `t`, so a re-render of frame 47 is bit-identical.

| Move | What it does | Where it earns its place |
| --- | --- | --- |
| `push_in` | slow out of the cut, fast into the subject | reveal beats |
| `pull_out` | withdrawal that reveals scale | "you were inside it" |
| `crane_up` | vertical reveal, decelerating at the top | opening (architecture motivates it) |
| `orbit` | parallax arc kept on the +X hero band | NegX discipline, depth separation |
| `dolly_zoom` | dolly in while FOV opens (vertigo) | the *lie* beat — space folds, subject size held |
| `whip_pan` | fast angular travel with baked smear | transition punctuation |
| `parallax_track` | lateral track along the line of action | momentum without drift |
| `dutch_roll` | diagonal that settles (never stays tilted) | destruction beat |
| `handheld` | layered breath + tremor, amplitude dies on the cut | presence |
| `speed_ramp` | 0.45× into impact → 3× through it → settle | the Tabahi hit |
| `locked` | patient, still | the one breath after chaos (never two in a row) |

Momentum primitives: `criticallyDamped(current, target, velocity, omega, dt)` and
`springImpulse(t, t0, amp, omega, damp)` — impact shake decays as a spring, not as noise, so it reads as
*force* instead of *jitter*. `beatSheet(duration, bpm)` / `beatPulse(t, bpm)` give a shared musical lattice
so cut points, SFX and typography can land on the same frame.

Framing rule learned the hard way: **visible height at distance d = 2·d·tan(fov/2)**. The first draft put the
camera 4 m from a 2.35 m pier at fov 21 and rendered a brown wall for 2 seconds. Any shot list must be checked
against that formula before it is rendered.

---

## 2. Sound design exists now — `python/sound_design_v16.py`

Nine procedural voices, no sample library, deterministic seeds:

| Voice | Recipe |
| --- | --- |
| `braam` | two detuned subs + pitch fall + saturated harmonic + sub rumble |
| `impact` | band-passed crack + 41 Hz thud + low body, soft-clipped |
| `riser` | 32-block noise band sweep + rising sine + tremble, ends exactly on the cut |
| `vacuum` | reverse swell that slams to **exact digital zero** for `hold_s` |
| `whoosh` | band-swept noise, sinusoidal envelope |
| `shimmer` | inharmonic FM bell cluster (1, 2.76, 5.4, 8.93) |
| `granular` | seeded grain cloud |
| `heartbeat` | two-stage 52/44 Hz thump |
| `rustle` | high-passed noise burst (foley proxy) |

Then: ITD/ILD stereo placement (`place_stereo`), a synthetic room IR (`room_ir` + `apply_room`), and
**two-pass ffmpeg `loudnorm` with the measured result printed** (`master_to`). The vacuum is re-zeroed
*after* the reverb pass — reverb tails from the riser would otherwise leak into it (measured: −15.5 dBFS
where the plan promised silence — a real bug this tool caught on itself).

---

## 3. Measured media receipts — `validators/media_receipts.py` (H3)

`verify_imax_mp4` measures the *decoded* file; this validator turns those numbers into a receipt
(sha256 + frame count + min luma + ABA spikes + LUFS + true peak + vacuum RMS) and fails on:
`MEDIA-00` no receipts / `MEDIA-01` no frames / `MEDIA-02` black frames / `MEDIA-03` flicker /
`MEDIA-04` loudness out of window / `MEDIA-05` true peak / `MEDIA-06` vacuum not silent /
`MEDIA-07` file hash mismatch (stale or swapped).

```bash
PYTHONPATH=/tmp/py python3 tools/director-producer-os/validators/media_receipts.py \
  --mp4 exports/<slug>/<slug>.mp4 --frames <N> --shot-cuts 34,63 --vacuum 2.00:2.40 \
  --out projects/<slug>/media-receipts.json
python3 tools/director-producer-os/validators/media_receipts.py --plan projects/<slug>/director-plan.json --check
```

Missing file ⇒ exit **2** with `status: "unavailable"`. It never invents a measurement.

---

## 4. First end-to-end slice (built, rendered, measured — not promised)

`projects/tabahi-motion-probe-v16/` — 3.0 s, 90 frames, 540×960 probe of the *pipeline*, not the film:

| Item | Result |
| --- | --- |
| Shots | `S01_CRANE_REVEAL` → `S02_DOLLY_ZOOM` → `S03_SPEED_RAMP_IMPACT` |
| Impact | frame 73 (t = 2.45 s), 64 seeded fragments, deck sags one-way (never returns) |
| Post pass | grain + vignette + chromatic aberration + filmic S-curve (half-float target) |
| Sound | 11 cues, vacuum 1.85–2.45 s |
| Measured | **90 frames, min luma 21.7, ABA spikes 0, −14.2 LUFS, TP −2.8 dBTP, vacuum −180.0 dBFS** |
| Receipts | `projects/tabahi-motion-probe-v16/media-receipts.json` (verdict PASS) |

That is the first time in this repository that a rendered MP4 was measured and the numbers written down.

---

## 5. Honest verdict — where the level still is not

**Fixed by this work:** camera direction (vocabulary + momentum), sound design (procedural + measured),
loudness discipline, vacuum integrity, decoded-file verification, filmic post pass.

**Still not film-grade:** the *look*. The probe reads as blocks in the dark because:

1. **No authored asset library.** Geometry is primitives (`BoxGeometry`, `CylinderGeometry`). Film-grade
   concrete needs sculpted/chipped silhouettes, rebar, stains, aggregate; film-grade humans need a
   50k+ triangle head, skin maps and hair cards — the current hero actor is 13k triangles *total*.
2. **No material library.** Procedural `MeshStandardMaterial` with a constant colour cannot carry
   texel density, edge wear, or wetness maps. (The `rolex_movement_v15.glb` at 108k tris proves props
   *can* be authored — there is simply no equivalent for sets and people.)
3. **No reference-driven look-dev loop.** Nothing in the pipeline compares a frame to a target still.
   Until a perceptual metric exists, "level" remains an argument instead of a number.
4. **No depth of field / motion blur.** Grain and vignette are cheap; separation comes from DOF and
   shutter-accurate blur, which need a real post chain (`EffectComposer` + bokeh + accumulation).

Priority order to close it: **asset library → material library → reference metric → DOF/blur → DPOS plan emit.**
Anything that claims "Tabahi level" before those four will be lying.


---

## 6. V16.2b — materials, depth of field, and a number for "level"

### 6.1 Material Lab (`core/material_lab_v16.js`)

Surfaces were a single flat colour, which is why frames read as "boxes". `createConcreteMaps()` now
generates 512² PBR maps from seeded value noise + fBm — no image files, deterministic:

| Map | Content |
| --- | --- |
| albedo | aggregate speckle + medium clumps + coarse blotches − stain − vertical water streaks − wet darkening |
| roughness | wet streaks and polished patches toward 0.1, aggregate toward 0.95 |
| normal | sobel of a combined height field (fine + med + coarse − streaks) |

Wrappers: `makeConcreteMaterial({tone, stain, wet, tint})`, `makeWetAsphaltMaterial()` (river/bank),
`makeSteelMaterial()` (girders, rebar). Fragments clone the concrete material, so debris is born with
aggregate instead of plastic.

### 6.2 Depth of field

The post pass now reads the render target's `DepthTexture`, linearises it, and derives a circle of
confusion from `|z − focus| / focalRange`; focus tracks the hero object, 12-tap ring blur, `coc²`
falloff. That is what separates a subject from a set — flat vignette cannot.

### 6.3 Frame Metrics (`validators/frame_metrics.py`) — "level" as a number

Per frame: exposure (mean luma, clip %), contrast (luma σ, p05/p95), detail (Sobel edge density),
chroma (saturation, Hasler-Süsstrunk colorfulness), palette (entropy), and a high/low frequency
energy ratio. Each axis is scored against a cinematic target band and averaged into a 0–100
**cinema-proximity** proxy.

Measured on decoded MP4 frames, old plate → materials + DOF + exposure plate:

| Time | Old | New | Δ |
| --- | --- | --- | --- |
| 0.7 s | 73.3 | 80.9 | +7.6 |
| 1.9 s (hero) | 78.7 | **90.1** | +11.4 |
| 2.7 s (impact) | 73.2 | 70.5 | −2.7 |
| mean | 75.1 | 80.5 | **+5.4** |

Two of three frames improved; the impact frame regressed because DOF softens the fragment field —
honest, and it is the next thing to fix (reduce blur during the impact beat instead of during the
whole film).

**Ceiling check:** the same tool applied to a *film still* would be the reference. These proxies cannot
judge composition, acting, or silhouette quality, so 90 proximity is "cinematically plausible exposure
and contrast", not "Tabahi level".


---

## 7. V16.2c — the post pass was never running (found, fixed), DOF gate, reference gap

### 7.1 A real bug worth remembering

v2 shipped "grain + vignette + CA + DOF + filmic curve" in the docs, but the page still ended with
`renderer.render(scene, camera)`: the post pass was **defined and never routed**. The v2 metrics that
improved came only from exposure and material maps. When the pass was finally wired it came back
**crushed** (mean luma 0.056) because a `WebGLRenderTarget` holds tone-mapped **linear** values —
`renderer.outputColorSpace` only applies to the canvas. Fix: apply the display transform in the
shader (`pow(col, 1/2.2)` after the filmic curve).

Lesson for every future film: **a post-pass that is not the last call in the frame function does not
exist.** Verify with a metric (mean luma), not with the code structure.

### 7.2 Depth of field must surrender on the impact beat

Blur is a quiet-scene tool. Gated by the same impulse that drives the camera shake:

```js
const sharpImpulse = t >= IMPACT_T ? Math.exp(-3.2 * (t - IMPACT_T)) : 0;
uMaxBlur = 2.6 * (1 - 0.88 * min(1, sharpImpulse));
```

Result on the impact frame: 70.5 → **83.6** proximity (no more soft shards).

### 7.3 Reference gap — "level" as a distance

A cinematic reference still (misty bridge, dusk) measured with the same tool:

| | ours (hero frame) | reference | gap |
| --- | --- | --- | --- |
| cinema-proximity | 86.1 | 99.5 | −13.4 |
| mean luma | 0.212 | 0.328 | −0.116 |
| contrast (σ) | 0.152 | 0.231 | **−0.079** |
| edge density | 0.037 | 0.041 | −0.004 |
| saturation | 0.322 | 0.326 | −0.004 |
| entropy | 4.55 | 5.59 | **−1.04** |

Read that honestly: our chroma and detail density already match the reference. What we lack is
**tonal range** (contrast) and **scene complexity** (entropy) — i.e. the frame is flat and empty, not
badly coloured. That is a lighting/set-dressing problem, not a colour-grading problem, and it is the
most actionable number in this repository.

### 7.4 Current probe ledger

| Version | Change | Mean proximity |
| --- | --- | --- |
| v1 | motion + sound + typography | 75.1 |
| v2 | PBR maps + exposure (post pass not running) | 80.5 |
| v3 | post pass fixed + sRGB + DOF gate | **84.8** |
| reference | cinematic still | 99.5 |


---

## 8. V16.2d — layered set + lighting ratio closed most of the gap

The reference gap said *contrast* and *entropy*, so the fix was set/lights, not grading:

| Lever | Change |
| --- | --- |
| FG layer | 3 dark railing posts + rail + 2 sagging cables at z≈5.4 (between lens and hero, DOF-blurred) |
| Atmospheric layer | 4 mist banks at z −5…−18, additive, 5%→2% opacity, drifting — enough to separate, not to veil |
| Ground truth | 26 dodecahedron rubble chunks at the pier base + 5 glossy puddles (specular anchors) |
| Lighting ratio | key 7.2 : fill 0.7 (≈10:1), hemisphere 0.20, warm rim 2.7 |
| Highlight anchors | 2 sodium deck lamps: emissive core + additive halo + point light — this is what lifts p95 |
| Post | S-curve mix 0.30, grain 0.032, vignette 0.34, exposure 1.32 |

Measured on decoded MP4 frames:

| Time | v1 | v4 | reference |
| --- | --- | --- | --- |
| 0.7 s | 73.3 | **94.9** | 99.5 |
| 1.9 s (hero) | 78.7 | **93.9** | 99.5 |
| 2.7 s (impact) | 73.2 | **91.6** | 99.5 |
| mean | 75.1 | **93.5** | 99.5 |
| p95 (highlights) | 0.42…0.51 | **0.57…0.68** | 0.78 |

Gap to the reference fell from **24.4 → 6.0 points** in one set-dressing pass.

What is still missing, in the metric's own words: **contrast 0.177 vs 0.231, entropy 4.96 vs 5.59,
luma 0.224 vs 0.328.** Translation: the frame is still too dark on average and too empty of *varied*
detail — that is authored set depth (more distinct layers at more distances), plus a real sky/mist
luminance, not another shader.

**Rule learned:** p95 (highlight level) is the axis a shader cannot fake. You cannot grade your way to
highlights that do not exist in the scene — you have to put a light source, a lit face, or a bright
surface in frame.


---

## 9. V16.2e — six depth layers closed the gap to 4.7 points

Layer order, camera-far to camera-near, each with its own luminance and silhouette language:

| # | Layer | z | Content |
| --- | --- | --- | --- |
| 1 | Sky | ∞ | gradient dome + 6 drifting cloud bands + warm horizon (the highlight source) |
| 2 | Far bank | −24…−34 | 5 power pylons, a tower crane, 18 varied trees, 10 birds |
| 3 | Mid | −4.6 | second pier, mist banks (−5…−18), city windows |
| 4 | Hero | 0.2 | the failing pier + cap + rebar + igniting crack |
| 5 | Near | 2.2…4.8 | 9 rubble chunks (rim-lit, blurred) |
| 6 | FG | 5.4 | railing posts, rail, two sagging cables (deep silhouette, DOF-blurred) |

Plus: deck lamps as in-frame light sources, 10:1 key:fill, S-curve 0.30, grain 0.032, DOF gated off on impact.

| | v1 | v4 | **v5** | reference |
| --- | --- | --- | --- | --- |
| mean proximity | 75.1 | 93.5 | **94.8** | 99.5 |
| p95 highlights | 0.40…0.54 | 0.57…0.68 | **0.66…0.79** | 0.78 |
| contrast σ | 0.132…0.158 | 0.152…0.179 | **0.178…0.213** | 0.231 |
| entropy | 3.36…3.82 | 4.33…4.96 | **4.41…5.05** | 5.59 |
| luma | 0.106…0.160 | 0.202…0.224 | **0.217…0.237** | 0.328 |

Remaining 4.7 points are concentrated in two axes: **entropy (+0.55) and mean luma (+0.09)**. Both say the
same thing — the reference is a *bright misty daylight* frame and ours is a *night* frame. That is a
creative choice, not a defect: the metric bands are satisfied, the reference simply sits at a brighter
end of them. Do not "fix" a night film by making it day; if a film is *meant* to be misty-bright, build
the mist (that is what layer 1 + 3 are for).

**The reproducible method, in order:** measure → find the axis with the biggest deficit → change the
*scene* (light source, layer, silhouette) → re-measure. Four passes took the probe from 75.1 to 94.8.
