# CAMBRIAN GENESIS II — *The Dynasty That Built Us* (508 MYA)

A **30.000-second (900 frames @ 30 fps)** procedural sci-fi paleo-cinema film about the Cambrian
explosion and the Burgess Shale fauna — built with **zero AI imagery, zero imported 3D assets and
zero Blender**. Every pixel is generated in code: Three.js geometry + custom GLSL shaders rendered
headlessly through Chromium/SwiftShader, encoded by FFmpeg, and scored by a pure-Python DSP engine.

**Master:** `exports/cambrian-genesis-3d/Cambrian-Genesis-II-30s-IMAX.mp4`
(1280×720 · H.264 High · AAC 320 kbps · −14.4 LUFS · −2.5 dBTP)

> V1 (`Ancient-Cambrian-Titans-SciFi-30s.mp4`) is kept for comparison. V2 rebuilds the sound design,
> the camera language and the on-screen type from scratch.

---

## 1. Story & shot lock (13 shots / 12 cuts)

| # | Shot | Frames | Time | Content |
|---|------|--------|------|---------|
| 01 | IRIS COLD OPEN | 0–40 | 0.00–1.33 | The animal holds in the void, mouth the only heat in frame; plates crack open on *"Look."* |
| 02 | DESCENT | 40–100 | 1.33–3.33 | Free-fall glide through the vent field and the light shafts |
| 03 | SILHOUETTE | 100–160 | 3.33–5.33 | Slow-motion lateral pass, backlit apex silhouette |
| 04 | APEX REVEAL | 160–235 | 5.33–7.83 | Megalophobic low angle; FOV opens on the braam (5.333 s) |
| 05 | RAPTORIAL STRIKE | 235–300 | 7.83–10.00 | Whip pan onto the feeding arm mid-swing, then settle |
| 06 | 24,240 LENSES | 300–365 | 10.00–12.17 | 40° orbit macro on the hexagonal ommatidia lattice |
| 07 | WAIT / VACUUM | 365–400 | 12.17–13.33 | Held breath: one glint, everything else darkness |
| 08 | IRIS OPEN | 400–480 | 13.33–16.00 | Dolly-zoom (vertigo) as the 32 plates bloom open |
| 09 | SNAP | 480–545 | 16.00–18.17 | Bullet-time bite on the braam; impact flash + camera kick |
| 10 | THE SWARM | 545–620 | 18.17–20.67 | Whip pan to the sea floor, trilobites scatter, ground skim |
| 11 | FIVE EYES | 620–710 | 20.67–23.67 | Orbit on *Opabinia*, *Hallucigenia* bokeh in the foreground |
| 12 | BURIAL | 710–800 | 23.67–26.67 | Avalanche, the dynasty sinks, crane to god view |
| 13 | BLACK STONE | 800–900 | 26.67–30.00 | Top-down Burgess Shale plate ignites; end title |

### Camera law
Every move is *integrated*, not keyed: anticipation (2–4 f) → contact on the transient → follow-through
and settle. Whip pans, crash zooms, contra-zooms, bullet-time (0.28× time scale), orbit rigs and a
ground skim all derive from one `poseAt(frame)` function, so the optical pass gets **analytic motion
vectors** (`pose(f) − pose(f−1)`) instead of noise. Shake = hand-held noise + impact impulse + cut kick,
scaled per shot; nothing in the film is a dead hold.

## 2. Audio master (V2 — trailer-grade)

Rebuild: `python3 projects/cambrian-genesis-3d/build_audio_cambrian_v2.py`

* 100 BPM grid (beat = 0.600 s = 18 frames); every cut lands on the grid.
* **Hits** are three layers sample-aligned: transient crack + mid body + sub, with a sub-drop tail.
  13 hits at `1.333 3.333 5.333 7.833 10.000 12.167 13.333 16.000 18.167 20.667 23.667 26.667 29.100`.
* **Braams** (root + octave + fifth through convolution) only where they earn it: `5.333 / 16.000 / 26.667`.
* **Risers** whose peak frame *is* the cut: `5.33 / 10.00 / 16.00 / 23.67 / 26.67`.
* **Whoosh + hit combos** on every cut; **silence box 12.98–13.55 s** before the drop.
* Foley: sonar pings, bubble columns, stone drag, 32-plate ratchet, mud surge, sub-heartbeat.
* Look-ahead sidechain ducking (45 ms) under every impact, convolution tails, EBU R128 two-pass.
* Result: **−14.4 LUFS, −2.5 dBTP, line spread 2.54 dB, hiss −46.2 dBFS**.

Narrator: `voice-00`, 1.000× (no time-stretch), 8 lines, last word at 29.76 s.

## 3. Kinetic typography

The only ink on screen. Eleven curated cards (`CARDS` in `director_cambrian.js`) replace subtitles:
each masks up from its baseline, compresses its tracking into place, and lands on a musical event.

`LOOK.` → `508,000,000 YEARS AGO` → `ANOMALOCARIS` → `RAPTOR CLAWS` → `24,240 LENSES` →
`WAIT.` → `32 PLATES` → `FIVE EYES` → `VANISHED` → `INTO BLACK STONE` → `GONE.`
plus the end title **CAMBRIAN GENESIS / THE DYNASTY THAT BUILT US** at 28.15 s.

No HUD, no callouts, no readouts, no progress bars.

## 4. Visual engine

| File | Purpose |
|------|---------|
| `page_cambrian.html` | Renderer bootstrap, raw-RGBA WebSocket streaming, optical pass, HUD compositing |
| `world_cambrian.js` | Abyss dome, caustic shafts, soft god-ray cones, shale seafloor, black smokers, snow, shoal, three creature rigs, burial system, fossil plate, `setStaging()` light control |
| `surface_cambrian.js` | **Cambrian Surface** — custom GLSL material (half-lambert abyssal key, procedural pores/strata, Fresnel rim, photophores, exp² water fog, filmic shoulder) |
| `director_cambrian.js` | 13-shot choreography + `choreoAt()` creature performance + camera rig + kinetic type |
| `voice-lock-cambrian.json` | Frame lock: 8 lines, 59 word alignments, 900-frame `[sub, trans]` GPU audio envelope, 13 impacts, 41 beats |

Post: `createImaxOpticalPass` — Vogel-spiral DoF, dual-kawase bloom, chromatic aberration, directional
motion blur, ACES, grain.

## 5. Render & QA

```bash
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/cambrian-genesis-3d/page_cambrian.html \
  --mode full --w 1280 --h 720 --frames 900 --workers 2 --chunk 90 \
  --export-dir exports/cambrian-genesis-3d --build-dir /tmp/cambrian_v2_build \
  --audio /tmp/cambrian_v2_build/cambrian_master_v2.wav \
  --out-name Cambrian-Genesis-II-30s-IMAX.mp4
```

Grade (lifts the abyss without crushing the highlights):

```bash
ffmpeg -i raw.mp4 \
  -vf "curves=all='0/0.062 0.30/0.368 0.68/0.724 1/1',eq=contrast=1.06:saturation=1.14" \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -colorspace bt709 -c:a copy -movflags +faststart out.mp4
```

Forensic QA (`forensic_qa_sdk.verify_imax_mp4`, 900 frames, 12 cuts, vacuum window `[13.2, 13.54]`,
`max_line_spread_db=9.6`, `max_hiss_floor_db=-42`):

| metric | value |
|---|---|
| decoded frames | **900 / 900** |
| min luma | **13.57 / 255** |
| A-B-A spikes | **0** |
| integrated loudness | **−14.4 LUFS** |
| true peak | **−2.5 dBFS** |
| vacuum window | **−50.3 dBFS** |
| VO line spread | **2.54 dB** |
| stationary hiss | **−46.2 dBFS** |

## 6. Deliverables

| File | What |
|------|------|
| `Cambrian-Genesis-II-30s-IMAX.mp4` | the film (graded master) |
| `Cambrian-Genesis-II-Poster.jpg/.png` | 1920×1080 key art |
| `Cambrian-Genesis-II-QA-Sheet.jpg` | 13-shot forensic contact sheet |
| `Cambrian-Genesis-3D-Captions.srt/.vtt` | word-locked captions for the VO |
