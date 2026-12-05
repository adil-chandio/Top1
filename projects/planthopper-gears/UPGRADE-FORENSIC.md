# Project 003 — Forensic Upgrade Dossier

**Status of shipped v1:** 86.00 s, 1080×1920, 2,580 frames, −15.2 LUFS. It reads as a *diagram*, not as a
film. This file is the measured diagnosis and the exact stack that fixes it.

Everything below is either (a) a number measured on the shipped file, or (b) a technique with the
repo/line that implements it. No vibes.

---

## 1. What is actually wrong (measured)

### 1.1 Voice-over is 18 % dead air

The eight VO lines sit at the head of each beat; the rest of every window is empty.

| Beat | Window | Voice | Dead air | Fill |
| --- | --- | --- | --- | --- |
| B1 hook | 3.0 s | 2.72 s | 0.00 s | 91 % |
| B2 scale | 8.0 s | 6.06 s | **1.66 s** | 76 % |
| B3 mechanism | 15.0 s | 12.72 s | **2.00 s** | 85 % |
| B4 proof | 12.0 s | 7.23 s | **4.49 s** | 60 % |
| B5 twist | 11.0 s | 7.01 s | **3.71 s** | 64 % |
| B6 insight | 14.0 s | 12.53 s | 1.19 s | 90 % |
| B7 payoff | 12.0 s | 11.30 s | 0.42 s | 94 % |
| B8 loop | 11.0 s | 8.53 s | 2.19 s | 78 % |
| **Total** | 86.0 s | 68.3 s | **15.7 s (18 %)** | **79 %** |

That is why it feels long. A Short at this density needs **≥ 92 %** fill: 6–7 s of total air across
86 s, and what remains should be *deliberate* (one beat of silence before the moult reveal).

**Fix:** sentence-level VO, not beat-level. Generate 3–4 short lines per beat, butt-join them with
120–180 ms gaps, and let the music carry only the two intentional silences.

### 1.2 On-screen text is 1.3× the spoken word count

| Beat | Type elements | On-screen words |
| --- | --- | --- |
| B1 | 3 | 11 |
| B2 | 7 | 25 |
| B3 | 9 | 39 |
| B4 | 6 | 22 |
| B5 | 4 | 18 |
| B6 | 8 | 27 |
| B7 | 7 | 27 |
| B8 | 6 | 26 |
| **Total** | **50** | **195** |

Spoken words: ~150. So the viewer is reading more than they are hearing, on a 9:16 phone, while a
3D scene moves behind the text. Every element competes with the picture.

**Target:** **22 elements, ≤ 60 words**, and **at most one new element per 3 s**. Numbers become
*in-scene objects* (see §2.5), not HUD lines. This is the "3D caption" the brief asked for and v1
did not deliver.

### 1.3 Why it reads as a toy

| Symptom | Root cause in v1 | Number |
| --- | --- | --- |
| Plastic body | one `MeshStandardMaterial`, one base colour `0x6d5228`, no maps | 1 material for the whole animal |
| No micro-detail | geometry = spheres/capsules/cylinders, ~15 primitives | 0 texture maps, 0 normal maps |
| Flat light | 1 key spot + 1 rim spot + hemi; no HDRI | 0 environment HDRIs |
| Floating in void | no contact shadow, no floor plane, no AO | 0 AO passes |
| Everything sharp | camera has no DOF, no motion blur, no lens model | 0 optical effects |
| Video-grade finish | no tone curve beyond three's default, no grain, no halation | 0 finishing passes |
| Perfect camera | camera keys are pure lerp, no handheld, no breathing | 0 imperfection |

A macro photograph of *Issus* (see `ref/issus-nymph-reference.jpg`) has: a 4:1 shallow focus plane,
a warm rim on chitin, visible setae on every leg, banded leg segments, a wax filament tuft, a faceted
eye, and a dark blurred background. v1 has none of those.

---

## 2. The stack that fixes it

### 2.1 Optics first (cheapest, biggest perceived jump)

| Effect | Implementation | Target value |
| --- | --- | --- |
| Depth of field | `BokehPass` / `BokehShader2` (three/addons), or `PhysicalCamera` in three-gpu-pathtracer | f-stop 2.8 equivalent, focus **on the eye**, pull at B4/B6 |
| Focus pull | animate focus distance on the same frame clock as the camera | 2 pulls per film, 0.4 s each |
| Motion blur | shutter 180°: render 3 sub-frames and average, or `AfterimagePass` at low weight | only on the jump (B4) |
| Chromatic aberration | `ChromaticAberrationEffect` radial, 0.0015 | edges only |
| Halation / bloom | threshold 0.85, strength 0.35, radius 0.6 on the amber only | never on type |
| Lens dirt | one 512² dirt map multiplied into the bloom buffer, opacity 0.06 | static |
| Grain | seeded per-frame noise, 0.022 amplitude, 24 fps cadence | must be deterministic |
| Vignette + grade | `LUT3DEffect` with a teal-shadow / amber-highlight cube | 1 LUT |
| Tone map | `AgXToneMapping` (three-look assumes it) | replaces default |

Repos: `zhaoyilun/three-look` (all of the above in one call, incl. GTAO + PCSS + auto exposure),
`pmndrs/postprocessing` (LUT3D, Noise, CA effects merge into ~1 pass), `three.js/addons`.

### 2.2 Lighting

1. **HDRI**: Poly Haven CC0 (296 HDRIs, keyless API) — a forest-floor or macro-studio HDRI at
   1.0 intensity gives the chitin real reflections; v1 has a hand-painted 512² canvas env.
2. **Key**: soft area light 0.9 m at 45°, 5600 K, `PCSS` soft shadows (three-look `installPCSS`).
3. **Rim/kicker**: 1 cool 7000 K strip behind at 1/3 key — this is what makes chitin read as chitin.
4. **Ground**: a 2 m leaf plane with a real texture + contact shadow; the animal must bend a leaf.
5. **GTAO** at 0.8 radius for contact darkening in leg joints and tooth roots.

### 2.3 Materials (this is what kills "plastic")

- Chitin: `MeshPhysicalMaterial` + `SubsurfaceScatteringShader` (three/addons) with a thickness map
  baked from geometry — amber scatters at the thin leg tips, not in the body.
- Micro-detail without UVs: `look.detailMaterial(mat, 0.03)` (triplanar procedural normal) from
  three-look — cheaper than authoring a normal map and enough for a 1080p phone frame.
- Per-part variation: 6 materials (head, pronotum, wing bud, abdomen band, leg, eye), each with its
  own roughness ±0.08 and colour jitter ±4 %, so nothing repeats.
- Eye: faceted (instanced hex cells) + `iridescence` 0.35, `clearcoat` 1.0.
- Setae: ~40 instanced tapered cylinders per leg, 0.004 units, roughness 0.9 — the single strongest
  "this is a real animal" cue at macro scale.

Geometry targets from the reference photo:
body length : height ≈ **2.4 : 1**; eye ≈ **0.16 × body length**; hind femur ≈ **0.55 × body
length**; abdomen **7 visible bands**; wax tuft = 6–8 tapered filaments at the rear.

### 2.4 Audio that carries the film

- 3–4 sentence-level TTS clips per beat, generated at once, joined with 150 ms gaps → 92–95 % fill.
- Two deliberate silences only: 0.6 s before `THROWN AWAY`, 0.5 s before the final boom.
- Score: one drone that *ducks* under every line (−3 dB, 120 ms attack), a mechanical tick bed locked
  to the gear rotation, one riser → one impact. No filler music in the gaps.
- SFX per cut is banned (v1 already follows this); SFX are caused by on-screen events only.

### 2.5 In-scene typography (replaces the HUD)

- Hero words: `TextGeometry` (real extrusion, bevel 0.02, depth 0.08) with the same physical
  material family as the prop it sits next to — so it catches the key light and casts a shadow.
- Place type **between camera and subject** (z = 0.4 × subject distance) so the DOF blurs it
  naturally. That is the "3D caption" look; a flat canvas overlay can never do it.
- One word can occlude the gear for 6 frames — that is a *shot*, not a lower third.
- Small data labels only: `30 µs`, `3.9 vs 5.5`. Everything else is spoken.
- Keep the honest chrome: `3D ILLUSTRATION` corner label stays, but as a thin engraved plate in
  scene depth, not a UI pill.

Repos: `three.js/addons/geometries/TextGeometry.js` (extrusion), `troika-three-text` (cheap SDF for
the small labels, web-worker glyph atlas, honours PBR materials).

### 2.6 Hero stills (poster, thumbnail, key art)

`gkjohnson/three-gpu-pathtracer` — same scene, same materials, path-traced:
measured throughput on a 5090 is ~15 spp/s at 1024², so a 1080×1920 poster at 512 spp ≈ 35 s per
frame. Use it for the cover, the 3 thumbnails and the key-art stills. **Not** for the 2,580-frame
film: at 15 spp/s a 200-sample frame is ~13 s → 9 h. Video stays rasterised; stills get traced.

---

## 3. Staged plan (each stage ships something watchable)

| Stage | Work | Time | Acceptance (measured) |
| --- | --- | --- | --- |
| **S1 — Pace & text** | sentence-level VO re-cut; HUD 50 → 22 elements; no geometry change | 45 min | dead air ≤ 7 %; on-screen words ≤ 60; re-mux, same picture |
| **S2 — Optics & grade** | DOF + focus pulls, bloom/halation, grain, LUT, AgX, vignette, CA | 2 h | 6 finishing passes live; no clipped highlights; LRA ≥ 5 |
| **S3 — Light & material** | HDRI, PCSS, GTAO, SSS chitin, per-part materials, leaf ground | 3 h | contact shadow present; SSS visible on leg tips; 0 flat-black areas |
| **S4 — Animal rebuild** | real proportions, 7 abdomen bands, setae, wax tuft, faceted eye | 4–6 h | silhouette matches reference at 3 angles; 40 setae/leg |
| **S5 — Type in depth** | extruded captions between lens and subject, DOF-blurred | 2 h | type casts shadow, blurs with focus |
| **S6 — Traced stills** | path-traced cover + 3 thumbs | 30 min | 512 spp, denoised |

Order matters: S1+S2 give the largest jump per hour. S4 is the only stage that truly removes the
toy read — everything else is polish on a plastic model.

---

## 4. What is *not* worth doing

- Re-encoding or sharpening the current master: the frame is the problem, not the codec.
- More HUD animation: adding motion to 50 text elements makes it worse, not better.
- 4K: 1080×1920 at 30 fps is correct for Shorts; the cost belongs in optics and materials.
- Path tracing the whole film: 9 h render for a look that S2+S3 gets 80 % of.
- Rigging the creature for a "real" jump: the film's claim is mechanical, and a canned physics
  jump would introduce a new honesty problem (it is not what the paper measured).

---

## 5. Sources used

- three.js `SubsurfaceScatteringShader` — GDC 2011 translucency approximation.
- `zhaoyilun/three-look` — GTAO, PCSS, bloom, DOF, film grade, AgX, procedural material detail.
- `pmndrs/postprocessing` — LUT3D, Noise, ChromaticAberration, selective bloom (merged passes).
- `gkjohnson/three-gpu-pathtracer` — v0.0.28; OIDN denoiser, ~15 spp/s @1024² (measured, RTX 5090).
- `troika-three-text` — SDF glyph atlas in a worker, PBR-compatible.
- Poly Haven — CC0 HDRIs/textures, keyless API.
- Burrows & Sutton (2013) *Science* 341:1254–1256 — all biological claims stay traceable to C1–C8.
- Reference: Wikimedia Commons, *Issus coleoptratus* nymph (local copy in `ref/`).
