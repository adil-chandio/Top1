# KAIROS SINGULARITY (V15)

A 16.0-second, 5-shot, seamlessly looping cosmic canyon film rendered **100% from HTML (Three.js / WebGL2 / custom GLSL) + Python**, with zero Blender / DCC assets.

## Pipeline

1. **Bootstrap sandbox runtime** (Three.js `0.174.0`, Vite, headless Chromium + SwiftShader, NumPy/SciPy/scikit-image/Pillow/soundfile, FFmpeg):
   ```bash
   bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh
   ```
2. **Validate director plan & anti-clone divergence**:
   ```bash
   python3 tools/director-producer-os/validators/director_linter.py projects/kairos-singularity-v15/director-plan.json
   ```
3. **Sculpt GLB hero assets + bake terrain/PBR maps (pure Python)**:
   ```bash
   PYTHONPATH=/tmp/py python3 projects/kairos-singularity-v15/build_glb_assets_kairos.py
   ```
   Produces 87,779 vertices across 5 binary glTF 2.0 files (`walker_chassis`, `walker_leg_parts`, `monolith_halo`, `orbital_probe`, `canyon_mesas`) via NumPy SDF marching cubes + Taubin smoothing + cavity AO + bevel lofts, plus `canyon_height.bin`, `canyon_albedo.jpg`, `rock_detail_normal.jpg`, `rock_grain.jpg`.
4. **Synthesize 16.0 s physical sound design & loop-locked score (pure Python DSP)**:
   ```bash
   PYTHONPATH=/tmp/py:tools/monarch-v6-imax-sdk/python python3 projects/kairos-singularity-v15/build_audio_kairos.py /tmp/kairos_build/audio/master_mix.wav
   ```
   - `time_stretch_applied = False` (1.000x native DSP; voiceless acoustic-world cut)
   - Two-pass linear EBU R128 `-14.2 LUFS` / `-1.5 dBTP` printmaster
   - Exact 330 ms digital vacuum `[6.150 .. 6.480 s]` (`-240 dBFS`)
   - 2.5–7 kHz stationary hiss floor `< -95 dBFS`; seamless audio loop boundary
5. **Preflight (loop-seam gate + beat stills — inspect before master)**:
   ```bash
   node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
     --page /projects/kairos-singularity-v15/page_kairos.html \
     --mode preflight --w 1280 --h 720 --frames 480 \
     --beats '[{"f":10,"label":"S01"},{"f":188,"label":"S02"},{"f":248,"label":"S03"},{"f":290,"label":"PORTAL"},{"f":330,"label":"S04"},{"f":410,"label":"S05"}]' \
     --export-dir /tmp/kairos_qa/preflight --build-dir /tmp/kairos_build/preflight
   ```
   Loop-seam gate: `measureLoopSeamMAE()` = **0.000 / 255** (`< 0.5` law).
6. **Full 480-frame master render + mux**:
   ```bash
   node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
     --page /projects/kairos-singularity-v15/page_kairos.html \
     --mode full --w 1280 --h 720 --frames 480 \
     --workers 1 --chunk 60 --max-chunks 8 \
     --audio /tmp/kairos_build/audio/master_mix.wav \
     --out-name Kairos_Singularity_V15.mp4 --crf 18 \
     --export-dir /home/user/Top1/exports/kairos-singularity-v15 \
     --build-dir /tmp/kairos_build/master
   ```
7. **Live preview server** (showcase MP4 + real-time WebGL2 engine toggle):
   ```bash
   node projects/kairos-singularity-v15/serve_preview.mjs 4173
   # http://localhost:4173/projects/kairos-singularity-v15/index.html
   # Live engine only: /projects/kairos-singularity-v15/page_kairos.html?live=1&w=1280&h=720
   ```

## Architecture

- `kairos_shaders.js` — Schwarzschild null-geodesic raymarcher (`createGargantuaSkyRenderer`: event-horizon shadow, photon ring, multi-crossing lensed disk, Doppler beaming, gravitational redshift, thin-air shadow window, Mie aureole), linear-HDR height fog + V14 triplanar scan wave, planar-reflection river with 6 walker-foot ripple wavefronts & HDR reflection shoulder, curl/advected river mist.
- `film_kairos_world.js` — canyon & vacuum-orbit scenes, PCF shadow key/fill/rim rig, GLB material upgrades, 6-DOF two-bone IK hexapod gait (`poseWalker`) with foot-locked water impacts, gyroscopic twin halos, monolith energy envelopes, planar reflection pass.
- `film_kairos.js` — deterministic 5-shot camera director (`SHOT_CUTS = [0, 96, 192, 288, 384, 480]`), hyperfocal DoF staging, sub-pixel motion vectors, Mode-7 Z-Portal (`f=285..293`) & Mode-6 bokeh loop closure (`f=456..479`) landing bit-identically on `f=0`.
- `build_audio_kairos.py` — Woodworth ITD/ILD binaural foley, Minnaert bubble splashes, Hertzian stone fracture, reverse suction into vacuum, 42 Hz brass sub-braaam, hull-conduction orbital telemetry ping, loop-folded binaural river & D-add9 bowed score.
