# Log Kya Kahenge? — *"The Amphitheater of 1,000 Eyes"* (V15.0 Master)

A `1080×1920` (`9:16`), `30.000 fps`, `38.000s` (`1,140` frames) Caravaggio-lit psychological courtroom-amphitheater short film built on the **Monarch V6 / V15.0 Hollywood IMAX Cinema SDK**.

## Creative & Technical Architecture
- **Archetype (`W20_STARK_CHIAROSCURO_VOID_SPOTLIGHT`):** `90.54%` structural/spatial/palette divergence vs `log-kya-kahenge-godv2`, `0` linter errors, `0` warnings (`50.0%` moving-shot ratio across `14` shots).
- **6 Bespoke PBR `.glb` Sets & Props + `240 Hz` Rigid-Body Physics Bake:**
  - `assets_glb/amphitheater_coliseum_v15.glb` — Three-tier curved obsidian marble coliseum (`1,000` watching eyes + crimson surveillance sightlines).
  - `assets_glb/brass_life_hourglass_v15.glb` — `2.05m` burnished 24K brass life hourglass.
  - `assets_glb/golden_shackles_altar_v15.glb` — Hinged 24K golden wrist cuffs & hanging chains locking onto the Groom's wrists (`S03`).
  - `assets_glb/anatomical_ribcage_clockwork_v15.glb` — Live coronal surgical cross-section revealing 18 ivory ribs & rotating 24K Rolex clockwork heart (`S05`).
  - `assets_glb/tribunal_masks_36_v15.glb` + `amphitheater_physics_v15.bin` — `36` sculpted porcelain society masks shattering in `240 Hz` Bullet-Time as stadium floodlights expose empty benches (`S08–S09`), plus `6` crashing basalt boulders on the `03:12 AM` debt scale (`S11`).
  - `assets_glb/atelier_and_ward_props_v15.glb` — Blueprint-to-stone petrifying acoustic guitar & brass telescope (`S04`) + `02:14 AM` ICU bedside ECG monitor (`S10`).
- **Forensic Telemetry:**
  - **Biomechanics IK Audit:** `26 / 26` character-shot checks passed (`0` failures).
  - **Seamless Loop Seam (`f=0` vs `f=1139`):** `0.0000 / 255` raw WebGL MAE (`1.6372 / 255` post-H.264 encode).
  - **Master Audio (`48 kHz` stereo):** `-14.7 LUFS` integrated (`LRA 2.8 LU`), `-2.8 dBTP` True Peak, Acoustic Vacuum 1 RMS `0.00e+00`, Acoustic Vacuum 2 RMS `3.40e-11`.

## Reproducible Build Pipeline
```bash
# 1. Validate Director Plan (Gate 0.5)
PYTHONPATH=/tmp/py python3 tools/director-producer-os/validators/director_linter.py \
  projects/log-kya-kahenge-amphitheater/director-plan.json

# 2. Build 6 Bespoke .glb Assets + 240 Hz Cannon-ES Physics Bake
PYTHONPATH=/tmp/py python3 projects/log-kya-kahenge-amphitheater/build_amphitheater_glb_assets.py
node projects/log-kya-kahenge-amphitheater/bake_amphitheater_physics.mjs

# 3. Synthesize & Master 48 kHz / 24-bit Audio Mix
PYTHONPATH=/tmp/py python3 projects/log-kya-kahenge-amphitheater/build_amphitheater_audio.py

# 4. Render Full 1,140-Frame 1080x1920 Master MP4
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/log-kya-kahenge-amphitheater/page_amphitheater.html \
  --mode master --w 1080 --h 1920 --frames 1140 \
  --workers 1 --chunk 76 --max-chunks 5 \
  --build-dir /tmp/amphitheater_build \
  --export-dir exports/log-kya-kahenge-amphitheater \
  --audio /tmp/amphitheater_audio/master_amphitheater_48k.wav \
  --out-name log_kya_kahenge_amphitheater_v15_master.mp4
```
