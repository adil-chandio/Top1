# Planthopper Gears — English Micro-CT Short

85-second, 9:16 English science film built from the script in Google Doc
`1TAl_6NPL-HFLC2CTuT1xyIWB0DkLgNJIspznVnwflRE`.

- **Director plan:** `director-plan.json` — 8 beats, 15 shots, W19 synchrotron
  micro-CT world, 0 linter errors.
- **Narration:** 8 English takes, local Piper `en_US-joe-medium`, processed
  through the BODY dialogue chain (zero time-stretch).
- **Sound:** 79 cues on 18 BODY DSP kernels, mechanical score, two digital
  vacuum windows, EBU R128 master.
- **Picture:** procedural Three.js insect/gear world, 1080×1920, 24 fps,
  2040 frames, IMAX optics, burned-in English captions.
- **Master audio measured:** −14.4 LUFS integrated, −1.2 dBTP, both vacuum
  windows at −240 dBFS; dry VO line spread 0.0 dB.
- **Final MP4 verified:** 85.0 s, 1080×1920, 24 fps, 2040 decoded frames,
  H.264 High + 48 kHz stereo AAC; post-AAC loudness −14.94 LUFS, −2.56 dBTP,
  LRA 5.5. SHA-256 `2a537179203652e52b8b27be1a08b1aec72f6a9fcb5d625185ea05a4fa1904e0`.
- **Deliverable:** `deliverables/planthopper-gears-en/planthopper-gears-en.mp4`
  (workspace export; gitignored by the repository's media policy).

## Reproduce

Runtime used in this sandbox: `/tmp/py` (NumPy/SciPy/soundfile/imageio-ffmpeg),
`/tmp/tts` (piper-tts 1.9.0), `/tmp/voices/en_US-joe-medium.onnx`,
`/tmp/v6_runtime` (Vite/Playwright/Three), `/tmp/chromium`, FFmpeg from
imageio-ffmpeg.

```bash
# 1. Optional: regenerate English narration (skips existing takes)
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-en/build_voice.py

# 2. BODY-kernel sound bed + English VO master + captions/SRT
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-en/build_audio.py

# 3. Frame-accurate manifest from the director plan
node projects/planthopper-gears-en/build_manifest.mjs

# 4. Preflight stills / full MP4
node projects/planthopper-gears-en/render.mjs --mode preflight --width 540 --height 960
node projects/planthopper-gears-en/render.mjs --mode full --width 1080 --height 1920 --workers 2

# 5. Delivery verification (ffprobe-equivalent stream/frame/loudness checks)
PYTHONPATH=/tmp/py python3 projects/planthopper-gears-en/verify_delivery.py
```

## Files

| Path | Purpose |
|---|---|
| `director-plan.json` | Producer/director/cinematography/sound blueprint |
| `monarch-soul-package.json` | BODY cue sheet (79 cues) |
| `audio/vo_script.json` | English narration and beat offsets |
| `audio/planthopper-gears-en-master.wav` | 48 kHz stereo BODY master |
| `audio/planthopper-gears-en.en.srt` | English subtitle sidecar |
| `visual/scene.js` | Procedural planthopper, gear racks, CT/meadow sets |
| `visual/page.html` | Three.js render page |
| `visual/manifest.json` | 15 shots / 2040 frames / 31 caption cues |
| `final/planthopper-gears-en.mp4` | Final H.264/AAC deliverable |
| `final/verification.json` | Machine-checked delivery report |

The universal renderer now accepts `--fps`; `render.mjs` passes the director
plan's 24 fps so the picture, captions and 85 s English master stay in sync
(the old hard-coded 30 fps path would have produced a 68 s cut).

Generated WAV/MP4 media stays in the workspace and is intentionally not
committed; the reproducible source, plan, manifests and scripts are versioned.
