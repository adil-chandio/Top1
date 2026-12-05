# MONARCH CAM V17 — "This Bug Has REAL GEARS in Its Legs"

**Species:** *Issus coleoptratus* (planthopper nymph → adult)
**Primary source:** Burrows, M. & Sutton, G. (2013). *Interacting Gears Synchronize Propulsive Leg Movements in a Jumping Insect.* **Science** 341(6151), 1254–1256. [doi:10.1126/science.1240284](https://doi.org/10.1126/science.1240284)

**Format:** 1080×1920 (9:16) · 30 fps · 2600 frames (86.6667 s) · Seamless S28→S01 loop
**Voice:** English VO (`voice-01`, locked in `voice-lock-plant-v1.json`)
**Stack:** 100% HTML + Three.js 0.174 (WebGL2) + cannon-es rigid-body bake + NumPy/SciPy DSP + trimesh GLB authoring. **Zero Blender.**

---

## Narrative Arc (8 Beats, 28 Shots)

| Beat | Time (s) | Science claim | On-screen honesty label |
|---|---|---|---|
| **B1 HOOK** | 0.00–6.23 | Real mechanical gears on the hind trochanter of a 5 mm planthopper | `3D ILLUSTRATION · HIND TROCHANTER` |
| **B2 SCALE** | 6.23–13.45 | ~5 mm nymph jumps ~1 m; without gears, leg desync causes mid-air yaw spin-out | `COUNTERFACTUAL SIM · WITHOUT GEARS` |
| **B3 MECHANISM** | 13.45–26.40 | 10–12 asymmetric curved/filleted chitin teeth (1:1) sync both hind legs within **≤30 µs** | `30 µs` monumental depth card + optical loupe |
| **B4 DEAD-NYMPH PROOF** | 26.40–38.87 | Pulling **one tendon on a dead nymph** fires both legs (2.01 ms, 3.9 m/s @ 50°, 432 g) — pure mechanics | `3D RE-ENACTMENT · BURROWS & SUTTON, 2013` / `TRAJECTORY SLOWED` |
| **B5 TWIST (Protected Climax)** | 38.87–47.98 | 220 ms dead-silence vacuum → final moult sheds the exuvia & gears: **GEARS: OFF** | Protected HUD-free climax ≥1.80 s |
| **B6 FRICTION & HYPOTHESIS** | 47.98–62.83 | Broken-tooth repair across moults = **HYPOTHESIS**; adults lack gears & switch to coxal friction (1.5 ms, 5.5 m/s, ~700 g) | `HYPOTHESIS (BURROWS & SUTTON)` + `NYMPH · GEARS ON` / `ADULT · GEARS OFF` |
| **B7 HISTORY & MATERIAL** | 62.83–75.47 | One-way asymmetric teeth + root fillets stop shear like engineered gears; described 1957, function proven 2013 via high-speed video | `ARCHIVAL RECONSTRUCTION · 1957` → `3D MICRO-CT ILLUSTRATION · 2013` |
| **B8 CTA & LOOP** | 75.47–86.67 | "Every tiny bug hides a machine" → canopy crouch → z-portal plunge back into meshing gears (frame 2599 == frame 0) | Seamless loop |

---

## Engineering & Pipeline

- **`build_audio_planthopper_v1.py`** — voice-lock timeline, ratchet ticks, tendon snap, binaural schlieren whooshes, 220 ms pre-twist digital vacuum (`42.0851–42.3051 s`, −240 dBFS), pure-linear + 5 ms lookahead + 4× `resample_poly` true-peak limiter (no FFmpeg `loudnorm`). Output: **−13.6 LUFS**, LRA **1.4 LU**, TP **−1.8 dBFS**.
- **`build_director_plan_v1.py`** — `W11_CELLULAR_INNER_CATHEDRAL` world, `H5_EDITORIAL_CHAPTER_CARDS_ZERO_BOX` HUD, `B5_TWIST`; director linter: **0 errors**, moving 57.1%, shallow DoF 28.6%, sole dolly-zoom on S15.
- **`build_glb_assets_plant_v1.py`** — trimesh-procedural GLBs: conjugate 12-tooth curved trochanter strips (`PITCH_R = 200 µm`, `ARC = 380 µm`, `Z = 9 µm`, bevel `0.75 µm`), articulated *Issus* nymph & adult, dew nettle canopy, 1957 mahogany/brass microscope + micro-CT ring.
- **`bake_physics_plant_v1.mjs`** — deterministic `cannon-es` rigid-body bake (74 tooth/chitin collisions): `dead_nymph_pull`, `yaw_spin_fail` (527.57 rad/s), 240 Hz shed-tooth cascade.
- **`pbr_chitin_v1.js`** — custom multi-scatter GGX + EON Oren-Nayar chitin BRDF, Airy thin-film epicuticle (warm champagne-bronze), exact 2-sublattice staggered `hexVoronoi` setal pits, scale-invariant clamped derivative bump (`≤0.28 rad`), fixed-Vogel 9-tap PCF shadows (zero salt-and-pepper acne), Kaplanyan/Toksvig specular AA.
- **`nle_compositor_plant_v1.js`** — RGBA16F HalfFloat pipeline; adaptive Halton(2,3) 3-subframe 180° shutter; 9-blade gather bokeh; 3D depth-buffer-occluded Bebas typography; 2.45× barrel-refract loupe; 6 linear-HDR dual-FBO transitions (incl. bespoke gear-ratchet tooth wipe); ACES + Kodak-2383 split-tone + IGN triangular dither.
- **`film_plant.js` / `page_plant.html`** — closed-form seek-safe director evaluation (no accumulated state), `assertFiniteMaterialUniforms()`, per-shot `CameraGuard`, glyph-verified kinetic cells (Montserrat fallback for `µ`/`×`).

## Verified Preflight Metrics (1080×1920)

- **All 28 shots `CameraGuard`: PASS**
- **Engine loop-seam RGB MAE:** `0.061 / 255` (threshold `< 0.5 / 255`)
- **Cover:** `exports/planthopper-gears-monarch-v1/Cover_Planthopper_V1.png`

## Reproduce

```bash
# 1. Audio + Director Plan (always run together: audio rebuild resets protected_climax_windows_s)
PYTHONPATH=/tmp/py:tools/monarch-v6-imax-sdk/python python3 projects/planthopper-gears-monarch-v1/build_audio_planthopper_v1.py
python3 projects/planthopper-gears-monarch-v1/build_director_plan_v1.py
python3 tools/director-producer-os/validators/director_linter.py projects/planthopper-gears-monarch-v1/director-plan.json --no-history

# 2. GLBs + Physics bake
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-monarch-v1/build_glb_assets_plant_v1.py
node projects/planthopper-gears-monarch-v1/bake_physics_plant_v1.mjs

# 3. Full 1080x1920 master (resumable 15-chunk plates)
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/planthopper-gears-monarch-v1/page_plant.html \
  --mode full --w 1080 --h 1920 --frames 2600 --workers 1 --ready-flag __IMAX_READY__ \
  --export-dir exports/planthopper-gears-monarch-v1 --build-dir /tmp/plant_v1_render \
  --audio exports/planthopper-gears-monarch-v1/Master_Mix_Planthopper_V1.wav \
  --out-name Planthopper_RealGears_Monarch_V17_raw.mp4

# 4. Live showcase preview
node projects/planthopper-gears-monarch-v1/serve_preview.mjs 4176
# -> /projects/planthopper-gears-monarch-v1/index.html
```
