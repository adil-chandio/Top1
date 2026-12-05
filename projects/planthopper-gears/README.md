# Project 003 — *Gears In The Legs*

An 86-second vertical film about the mechanical gears inside the nymph of *Issus coleoptratus*,
and why the adult throws them away.

- **Master:** `exports/planthopper-gears/Master.mp4` (62.9 MiB, 6.0 Mb/s, gitignored)
- **Published web master:** `public/demos/issus-gears.mp4` (31.3 MiB, H.264 High CRF 19 + deband,
  PSNR 52.2 dB against the master, 8-bit yuv420p so every browser can decode it)
- **Frame:** 1080 × 1920 (9:16), 30 fps, 2,580 frames, 86.00 s
- **Picture:** 100 % procedural Three.js illustration (no footage, no stock, no AI video)
- **Voice:** one English narrator, eight lines, one per beat
- **Page:** `/monarch-studio/issus/`

## Why the film exists

The handed-off brief asked for one thing: a short that makes a real biomechanical result feel
impossible, then explains it honestly. The gears are real and published; the *reason* the adult
loses them is a hypothesis. The film must never blur that line.

## Timeline (30 fps)

| Beat | Frames | Time | Job | Claims |
| --- | --- | --- | --- | --- |
| B1 | 0–89 | 0:00–0:03 | Hook — gears, close, no context | C1 |
| B2 | 90–329 | 0:03–0:11 | Scale — 5 mm body, 1 m jump | C4 |
| B3 | 330–779 | 0:11–0:26 | Mechanism — 11 teeth, mesh, 30 µs sync | C1, C2, C3 |
| B4 | 780–1139 | 0:26–0:38 | Proof — the dead-insect leg pull | C7, C4 |
| B5 | 1140–1469 | 0:38–0:49 | Twist — final moult, gears dropped | C5 |
| B6 | 1470–1889 | 0:49–1:03 | Insight — repair vs permanence, 3.9 vs 5.5 m/s | C5, C6 |
| B7 | 1890–2249 | 1:03–1:15 | Payoff — one-way teeth, fillet base, 1957 → 2013 | C3, C8 |
| B8 | 2250–2579 | 1:15–1:26 | Loop — "every insect hides a machine" | C1 |

**H1** (adults lose the gears because a broken tooth is permanent, a nymph can re-grow one) is
labelled `HYPOTHESIS` on screen at B6 and in the claim table on the project page.

## Loop

Frame 2,579 is graded against frame 0 — same camera key, same light, type already gone, chrome
already faded. Measured on the delivered MP4: **PSNR 35.1 dB** (≈ 4.4 / 255 MAE), and the seam
carries no type pop and no camera jump. That is what lets the Short be watched twice without a
visible cut.

The preflight rig (`measureLoopSeamMAE` in the page) reported 0.58 / 255 before the type and
lighting revisions; the shipped number above is measured from the encoded master instead, because
that is the file a viewer actually loops.

## Build

```
projects/planthopper-gears/
  film_planthopper_world.js   # scene, materials, creature, gears, env map, evaluate(state)
  film_planthopper.js         # beats, camera keys, HUD, per-frame state
  page_planthopper.html       # mounts the world, exposes renderFramePNG / measureLoopSeamMAE
```

The world is seeded (`mulberry32`), so every render is byte-reproducible. Metals use a procedural
equirectangular environment (`makeEnvTexture`) pushed through `PMREMGenerator` — without it,
`metalness ≥ 0.8` renders black in this scene.

### Render

```sh
rm -rf /tmp/ph_full
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/planthopper-gears/page_planthopper.html \
  --mode full --w 1080 --h 1920 --frames 2580 --workers 2 --chunk 430 \
  --build-dir /tmp/ph_full --export-dir exports/planthopper-gears \
  --audio /tmp/ph_audio_master.wav --out-name Master.mp4
```

Always delete the build dir first — the CLI resumes from existing plates.

## Sound

Built with numpy/scipy at 48 kHz (`/tmp/build_ph_audio.py`, reproducible from the eight VO files):

- low D drone with a slow breathing LFO across all 86 s
- a pulse that starts exactly when the gears appear (B3) and stops when they are dropped (B5)
- a tooth-tick bed timed to the mesh (16ths in B3, halves in B4)
- one riser into the moult stamp, one impact as the gears leave
- pad chords per beat, ducked 42 % under the voice

Master measured **−14.9 LUFS integrated, −1.6 dBTP** before the MP4 limiter. The delivered MP4
measures **−15.2 LUFS, −1.7 dBTP** (AAC 259 kbps VBR, `alimiter=limit=0.708`).

## Honesty rules (binding)

1. Never call the picture "real" or "lab footage" — the corner label `3D ILLUSTRATION` is on
   every frame.
2. The gear-loss reason is a hypothesis, worded as a question and labelled on screen.
3. Only *Issus coleoptratus* is claimed. The 12,000 planthopper species are not said to have gears.
4. No like/subscribe ask, no disgust bait, no banned Monarch-channel words.
5. Every number on screen traces to C1–C8 or is not shown.

## Source

Burrows, M. & Sutton, G. P. (2013). *Interacting gears synchronize propulsive leg movements in a
jumping insect.* Science 341, 1254–1256. doi:10.1126/science.1240284
