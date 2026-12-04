# ABYSSAL APEX V16 — "ULTRA MONARCH / TABAAHI CUT"

30.0-second seamless, pure-cinema prehistoric sci-fi deep-sea film built **100% from code**:
pure HTML + Three.js r174 / WebGL2 GLSL + Python (NumPy / SciPy / scikit-image).
**Zero Blender. Zero downloaded 3D models. Zero external audio samples.**

## Deliverables (`exports/abyssal-apex-v16/`)
- `Abyssal_Apex_V16.mp4` — 1280×720 @ 30 fps, 900 frames, H.264 CRF 18 + AAC 320 kbps stereo master
- `Master_Mix_V16.wav` — 48 kHz / 24-bit PCM binaural master (−15.0 LUFS, **7.0 LU LRA**, −1.4 dBTP)
- `Cover_Abyssal_V16.png` — S08 guillotine contact frame (f=601)
- `QA_Sheet_Abyssal_V16.jpg` — 12-beat QA contact sheet
- `audio_report_v16.json` — measured loudness, LRA, hiss floor, vacuum & loop-seam metrics

## 10-Shot Causal Story Arc (`SHOT_CUTS_V16 = [0, 75, 162, 246, 330, 408, 486, 558, 666, 780, 900]`)
| Shot | Frames | Time (s) | Lens | Story Beat & Anchors |
|---|---|---|---|---|
| S01 | 0–74 | 0.0–2.5 | 24 mm truck | Hadal trench intrusion; 0.35s near-lens Kronos-7 flyby; **1.60s** 9 m predator shadow + heartbeat behind rift |
| S02 | 75–161 | 2.5–5.4 | 28 mm chase | Bow pierces hex rift **4.40s** (reverse-reverb suction + membrane tear + ear-pop + refractive shockwave) |
| S03 | 162–245 | 5.4–8.2 | 35 mm truck | Golden Devonian caustics; crinoid parallax; Anomalocaris eye-snap **7.30s**, panicked bolt **7.55s** |
| S04 | 246–329 | 8.2–11.0 | 85 mm macro | Opabinia 5 compound eyes + proboscis claw; snap **9.30s**; burrows into occluding silt wipe **10.40s** |
| S05 | 330–407 | 11.0–13.6 | 40 mm MS | Silt clears; bay doors **11.25s**; sonar pings **11.90s / 12.90s** curl trilobites; distant skull echo **13.22s** |
| S06 | 408–485 | 13.6–16.2 | 28→42 mm dolly-zoom | Light dies; **vacuum `[15.20..15.53]`**; amber tapetum eyes open **15.42s** inside dead silence |
| S07 | 486–557 | 16.2–18.6 | 26 mm low WS | **16.30s** 36.71 Hz D1 braaam + tail-blast vortex lunge; **17.35s** wake shoves Kronos-7 hull |
| S08 | 558–665 | 18.6–22.2 | 40 mm MCU (3→5° Dutch) | **19.90s** guillotine slam + **90 ms hitstop** + speed-ramp + cavitation torus; **21.25s** crush chew |
| S09 | 666–779 | 22.2–26.0 | 28 mm pull-out | Stern-reversal thruster escape climb; damaged lamp flicker; 8.8 m Dunkleosteus banks for 2nd pass |
| S10 | 780–899 | 26.0–30.0 | 24 mm WS | Stern exits rift **27.20s**; snout slams hex wall **28.40s**; rift implodes **29.10s**; 0.8s mist dissolve → S01 |

## Research-Driven Algorithms Applied
1. **Physical camera operator (seek-safe)**: 5-node Gauss–Laguerre quadrature convolves the ideal camera target path with a critically-damped 2nd-order spring impulse response `h(s) = (s/τ²)e^(−s/τ)` — true lag & overshoot with zero stateful integration across seeks.
2. **Eiserloh camera juice**: trauma² mapping on C1-smooth value noise (position + pitch/yaw/roll), directional underdamped spring kicks, closed-form 90 ms hitstop (`8%` world rate) followed by `1.38×` exponential speed-ramp recovery.
3. **Underwater optics**: dual-lobe Henyey–Greenstein (`g1=0.78`, `g2=−0.18`) forward Mie scattering, jittered 4-tap caustic sun-shaft raymarch, dual-scale `WaterThreeJS`-style iterated caustic networks projected in world space onto terrain *and* creatures, exponential Beer–Lambert extinction `(0.165, 0.072, 0.050)`.
4. **Paleobiology & geometry (Engelman 2024)**: stiff thunniform anterior trunk (`_SWIM` bend only posterior to `x=0.3`), extreme-anterior pectorals, tiny pelvics, 4-bar arthrodire cranial linkage (42° max gape), flattened recurved osteodentine fang-plates + shearing keels, healed raking cheek scars, trilinear `∇F` SDF normals (scikit-image marching cubes + `scipy.ndimage.map_coordinates`), `_RIGPOS` pre-pivot attribute for rig-space shader masks (side-eye radial slit pupil + fibrous amber iris + tapetum lucidum).
5. **Material micro-structure**: band-limited fBm derivative bump (eliminates Nyquist salt-and-pepper normal aliasing at macro distances), Airy thin-film chitin iridescence, back-lit wrap SSS on lobes/plumes/mucosa, GTAO, `RGBA16F` linear-HDR pipeline, 2.3:1 anamorphic streak bloom, radial pressure-shock refraction, luminance-weighted grain & exact sRGB OETF after ACES.
6. **Tabahi DSP**: 4-layer staggered impacts (`0 ms` 2–8 kHz crack → `+9 ms` 190–500 Hz inharmonic modal body HPF 140 Hz → `+16 ms` octave-dropping 74→34 Hz sub → `+24 ms` decorrelated pitch-falling cavern tail); 100%-wet reversed velvet-noise RIR suction ending on exact contact sample; −14 dB psychoacoustic pre-hit dips; impact-envelope sidechain ducking on BED; selective POV LPF; fractional-delay Doppler + Woodworth ITD/ILD; memoryless streaming detail-lift + analog `tanh` console saturation + pure linear gain with 5 ms circular lookahead true-peak limiter (max GR only −1.88 dB → wide **7.0 LU LRA** vs V15's 3.3 LU).

## Forensic Bugs Fixed vs V15
- Pivot-local vs rig-space eye offset & erased side pupil → `_RIGPOS` attribute + radial iris/pupil shader.
- Backwards seafloor triangle winding (`(a,b,c)` = −Y normal) → entire seafloor was backface-culled from above; fixed `(a,c,b)` so silt, caustics & contact shadows render.
- Wrong head-on yaw (`+π/2` points `+X` to `−Z`, away from camera) → `yaw = −π/2` faces `+Z` toward lens.
- Close-range HDR spotlight / viewport / buoy bleach-out under ACES → calibrated physical `decay=2` lights, tamed emissives & flashes.
- FFmpeg `loudnorm LRA=9` silently falling back to `dynamic` RMS compression (squashing raw 14 LU mix to 4.4 LU) → replaced with transparent saturation + pure linear gain + lookahead limiter.

## Reproduce
```bash
# 1. Compile GLBs + terrain + silt/normal textures (~5 s)
PYTHONPATH=/tmp/py python3 projects/abyssal-apex-v16/build_glb_assets_v16.py

# 2. Lint director plan (same-world Director's Cut -> --no-history)
python3 tools/director-producer-os/validators/director_linter.py projects/abyssal-apex-v16/director-plan.json --no-history

# 3. Build binaural audio master (~5 s)
PYTHONPATH=/tmp/py python3 projects/abyssal-apex-v16/build_audio_abyssal_v16.py

# 4. Render 900 frames + mux AAC master
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/abyssal-apex-v16/page_abyssal_v16.html \
  --mode full --w 1280 --h 720 --frames 900 --workers 1 --chunk 60 --max-chunks 15 \
  --ready-flag __IMAX_READY__ \
  --audio "$PWD/exports/abyssal-apex-v16/Master_Mix_V16.wav" \
  --out-name Abyssal_Apex_V16.mp4 --cover-name Cover_Abyssal_V16.png \
  --qa-name QA_Sheet_Abyssal_V16.jpg --crf 18 \
  --build-dir /tmp/abyssal_v16/full --export-dir exports/abyssal-apex-v16

# 5. Live preview (:4175)
node projects/abyssal-apex-v16/serve_preview.mjs 4175
```
