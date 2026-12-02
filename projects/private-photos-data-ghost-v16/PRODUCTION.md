# Copy Chain / Data Ghost — V16 Proof (private-photos-data-ghost-v16)

**Goal:** prove the studio can hit Reference 1's *level* (Roman Urdu screen-native
explainer, dense readable captions, physical print art direction, filmic grade,
designed silence, invisible loop) with original material — before scaling to
60–90 s films.

## What this proof is

- **Subject:** a deleted phone photo that comes back, because deleting removed a
  reference while five independent copies survived.
- **Format:** 9:16, 1080×1920, 30 fps, 61.5 s, H.264 CRF 21.5 + AAC 320k, faststart.
- **Language:** Roman Urdu burned-in captions, two short lines per beat, phone-safe.
- **Art direction:** drafting-studio "copy chain" diagram — navy vellum grid, coral
  reserved for the live copy/gate, brass for the rule and the final vault door.
  Deliberately *not* the previous episode's warm rooftop drama (`W22`) and not the
  obsidian-teal laboratory look; archetype `W18_ARCHITECTURAL_BLUEPRINT_CUTAWAY`.
- **Structure:** 5 acts — returned tile → one photo / five copies → who holds it →
  the delete checklist + vault gate → loop back to the same tile.

## Pipeline actually used

| Stage | Tool | Artifact |
|---|---|---|
| Director plan (Gate 0.5) | `tools/director-producer-os/validators/director_linter.py` | `director-plan.json`, **0 errors / 1 warning** |
| Film drawing (deterministic, frame-numbered) | `film_ghost.js` `drawFrame(ctx, W, H, frame)` | single entry point, no randomness |
| Grade + finishing | V12 GOD-V2 composer (ACES, bloom, halation, grain, vignette) | `page_ghost.html` |
| Frame render + encode | `tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs` (resumable chunks, 2 workers) | `exports/private-photos-ghost/*.mp4` |
| Sound design (no music) | `audio_mix.py` — synthesised lamp hum, glass ticks, paper, brass, latch | `raw_mix.wav` |
| Loudness master (reproducible) | `master_audio.py` — two-pass ffmpeg `loudnorm`, linear | **−14.0 LUFS / −1.0 dBTP** |
| Decoded QA scorecard | `qa_scorecard.py` → `forensic_qa_sdk.verify_imax_mp4` | `exports/private-photos-ghost/qa_report.json` |
| Editorial contract tests | `node --test film_ghost.test.mjs` | **5/5 pass** |

## Measured QA (not claimed — measured in this container)

- Decoded frames: **1845 / 1845 exact**, 0 decode errors, 0 black frames, **0 A→B→A flicker spikes**.
- Loop seam RGB MAE: **5.98 / 255** (threshold 9.5; invisible on a phone). Preflight seam check: 4.89.
- Integrated loudness: **−14.0 LUFS**; true peak **−1.0 dBTP** on the master WAV,
  **−2.8 dBTP** after the mux's AAC encode (reference clips at +0.1/+0.3 dBTP — we
  deliberately do not copy that defect).
- Designed silence: **43.15–43.95 s is true digital zero** (measured −240 dBFS RMS in
  the decoded MP4), which neither reference attempts.
- Repo test suite after this change: **106 / 106 pass**; project contract tests **5 / 5**;
  director gate **0 errors / 1 pacing warning**.
- Final MP4: 23.67 MB, H.264 High CRF 21.5, 3072 kb/s video, AAC 320k, faststart.
- Caption safe area: every caption sits inside 60–1200 px of a 1920 px frame,
  above the platform chrome; longest line 44 characters.
- Preflight contact sheet: `exports/private-photos-ghost/12Beat-QA-Sheet-V6-IMAX.jpg`.

## Honest gaps (must be closed before this is "level complete")

1. **No voiceover.** The reference is narrated; this proof is caption-led because the
   environment has no TTS/consented voice. Next step: record/consent a Hindi-Urdu VO,
   then re-time captions to the voice-lock (`word_aligner_v10.py`) — the caption
   contract already fails the build if lines drift.
2. **No human review round yet.** This is the "internal review" cut, not "approved".
3. **Art is 2.5D print-world, not photoreal.** That is a deliberate ceiling for a
   10–60 s explainer; a character/photoreal film still needs the Blender path.
4. **Asset reuse is zero by design** — no GLB, no template. Reuse must come from
   the `assets/` foundry, not from copying this film's look.

## Reproduce

```bash
# 1. Gate 0.5
python3 tools/director-producer-os/validators/director_linter.py \
  projects/private-photos-data-ghost-v16/director-plan.json

# 2. Contact sheet / preflight
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/private-photos-data-ghost-v16/page_ghost.html --mode preflight \
  --w 1080 --h 1920 --frames 1845 \
  --build-dir /tmp/ghost_build --export-dir exports/private-photos-ghost

# 3. Sound + reproducible loudness master
PYTHONPATH=/tmp/py python3 projects/private-photos-data-ghost-v16/audio_mix.py
PYTHONPATH=/tmp/py python3 projects/private-photos-data-ghost-v16/master_audio.py

# 4. Master
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/private-photos-data-ghost-v16/page_ghost.html --mode master \
  --w 1080 --h 1920 --frames 1845 --workers 2 --chunk 175 --crf 21.5 \
  --build-dir /tmp/ghost_master --export-dir exports/private-photos-ghost \
  --audio exports/private-photos-ghost/master_mix.wav \
  --out-name Copy-Chain-Data-Ghost-V16-Proof.mp4

# 5. Decoded QA scorecard (frame count, flicker, loop, LUFS, true peak, silence)
PYTHONPATH=/tmp/py python3 projects/private-photos-data-ghost-v16/qa_scorecard.py
```

Render is chunked and resumable: `plate_*.mp4` under `--build-dir` are kept, so a
single changed beat re-renders only its own 175-frame chunk (~7 min) instead of the
whole film (~47 min on 2 vCPUs).

## Next three moves (in order)

1. Voice lock + word-aligned captions (this is the single biggest remaining gap
   versus the reference).
2. One human review pass with timecode notes; only then call the shot approved.
3. Reuse the *pipeline*, not the look, for film #2: new archetype, new palette,
   same gates, target ≤ 3 review iterations per shot.
