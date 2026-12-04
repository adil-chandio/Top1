# CAMBRIAN GENESIS — *The Alien Dynasty* (508 MYA)

A **30.000-second (900 frames @ 30 fps)** procedural sci-fi paleo-cinema film about the Cambrian
explosion and the Burgess Shale fauna — built with **zero AI imagery, zero imported 3D assets and
zero Blender**. Every pixel is generated in code: Three.js geometry + custom GLSL shaders rendered
headlessly through Chromium/SwiftShader, encoded by FFmpeg, and scored by a pure-Python DSP engine.

**Master:** `exports/cambrian-genesis-3d/Ancient-Cambrian-Titans-SciFi-30s.mp4`
(1280×720 · H.264 High · AAC 320 kbps · −14.5 LUFS · −2.6 dBTP)

---

## 1. Story & shot lock

| Shot | Frames | Time | Beat | Content |
|------|--------|------|------|---------|
| S01 | 0–144 | 0.00–4.83 s | *"Half a billion years ago, Earth belonged to alien monsters."* | Descent through the abyssal water column into the Burgess shelf; volumetric shafts; title **CAMBRIAN GENESIS** |
| S02 | 145–251 | 4.83–8.40 s | *"Meet Anomalocaris, our planet's first apex predator…"* | Megalophobic low-angle reveal of *Anomalocaris canadensis* — 13 pairs of undulating swimming flaps, 7-podomere raptorial appendages |
| S03 | 252–382 | 8.40–12.77 s | *"…hunting with twenty-four thousand crystal lenses."* | Macro dolly on the hexagonally-lensed compound eye (triplanar ommatidia shader) |
| S04 | 383–603 | 12.77–20.13 s | *"Wait."* + *"…an iris of thirty-two razor plates, built like a living camera shutter."* | Pre-twist `−180 dBFS` vacuum drop → Hitchcock contra-zoom under the head → 32-blade Peytoia oral cone snapping shut in bullet-time |
| S05 | 604–726 | 20.13–24.23 s | *"Five-eyed Opabinia snatched prey with a clawed trunk."* | *Opabinia regalis* and spined *Hallucigenia sparsia* silhouetted against black-smoker plumes |
| S06 | 727–899 | 24.23–30.00 s | *"Before their entire alien dynasty vanished into black stone."* | Mudslide burial → Burgess Shale slate plate with engraved fossil impressions; end title **FROZEN IN BLACK STONE** |

## 2. Audio master

* Narrator: `voice-00` (registered TTS voice), **1.000× natural speed — no time-stretch**.
* VO chain: 48 kHz → silence-trim → `normalize_and_polish_vo_clip` (−18.5 dBFS voiced RMS).
* Six lines scheduled onto a 30.000 s timeline, ending at 28.846 s.
* Score: D-minor bowed cello pad progression, crystalline marimba/pluck arpeggios, four
  Hans-Zimmer sub-braams (46.25 / 55.00 / 41.20 / 36.71 Hz), Shepard suction riser.
* Foley: abyssal sonar pings, hydrodynamic cut-whooshes, wet squelches, 8-tick compound-eye
  precision ratchet, 32-plate shutter crunch, Burgess Shale crystallization, sub-heartbeat.
* Sidechain look-ahead ducking (45 ms lookahead) + two-pass linear EBU R128 →
  **−14.2 LUFS target / −14.5 measured**, true peak −2.6 dBTP.

Rebuild: `python3 projects/cambrian-genesis-3d/build_audio_cambrian.py`

## 3. Visual engine

| File | Purpose |
|------|---------|
| `page_cambrian.html` | Renderer bootstrap, raw-RGBA WebSocket frame streaming, optical pass, HUD compositing |
| `world_cambrian.js` | Full procedural world: abyss dome, caustic shafts, god-ray cones, shale seafloor, black smokers, marine snow, shoal parallax, creature rigs, burial system, fossil plate |
| `surface_cambrian.js` | **Cambrian Surface** — custom GLSL material (half-lambert abyssal key, procedural pores/striations/mineral strata, Fresnel rim, photophores, exp² water fog, filmic shoulder) |
| `director_cambrian.js` | 6-shot camera choreography, contra-zoom, bullet-time iris, audio-reactive shake, kinetic typography |
| `voice-lock-cambrian.json` | Frame-locked edit decision list: line timings, 57 word-alignments, 900-frame `[sub, trans]` GPU audio envelope |

Post: `createImaxOpticalPass` (Vogel-spiral DoF, dual-kawase bloom, chromatic aberration, ACES, grain).

## 4. Render & QA

```bash
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/cambrian-genesis-3d/page_cambrian.html \
  --mode full --w 1280 --h 720 --frames 900 --workers 2 --chunk 90 \
  --export-dir exports/cambrian-genesis-3d --build-dir /tmp/cambrian_genesis_build \
  --audio /tmp/cambrian_genesis_build/cambrian_master_48k.wav \
  --out-name Ancient-Cambrian-Titans-SciFi-30s.mp4
```

Forensic report (final graded master): `900` decoded frames · min luma `9.64` · `0` A→B→A
flicker spikes · vacuum RMS `−180 dBFS` · stationary hiss floor `−50.3 dBFS`.
