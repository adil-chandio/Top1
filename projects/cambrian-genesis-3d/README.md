# CAMBRIAN GENESIS III — *The Dynasty That Built Us* (508 MYA)

A **30.000-second (900 frames @ 30 fps)** procedural sci-fi paleo-cinema film about the Cambrian
explosion and the Burgess Shale fauna — built with **zero AI imagery, zero imported 3D assets and
zero Blender**. Every pixel is generated in code: Three.js geometry + custom GLSL shaders rendered
headlessly through Chromium/SwiftShader, encoded by FFmpeg, and scored by a pure-Python DSP engine.

**Master:** `exports/cambrian-genesis-3d/Cambrian-Genesis-III-30s-IMAX.mp4`
(1280×720 · H.264 High · AAC 320 kbps · −14.6 LUFS · −2.6 dBTP)

> V1 (`Ancient-Cambrian-Titans-SciFi-30s.mp4`) and V2 (`Cambrian-Genesis-II-30s-IMAX.mp4`) are kept
> for comparison. **V3 is a dynamics cut, not a re-skin**: it rebuilds the hook, the exposure curve,
> the narration schedule and the score so the film swings from true black to blown-out assault
> instead of sitting in one narrow band.

## 0. What V3 changed (and why)

**V3.1 correction:** the first V3 build clipped **6.07 %** of the cold-open pixels and crushed the
burial to **67 % near-black**. The aggressive exposure contour plus the additive impact flashes and
smear frames were removed. Only changes that measured better than V2 survived.

V2 was measured, not judged: **LRA 2.2 LU** (a radio bed, not a trailer), every one of the 13 shots
inside a **34–48 luma band**, and **no true black** anywhere in a film about extinction. The cause
was structural — the narrator spoke across **28 of 30 seconds**, the longest gap between lines was
**0.39 s**, so there was nowhere for silence to live.

| change | before (V2) | after (V3.1) |
|---|---|---|
| loudness range | 2.2 LU | **6.0 LU** |
| frame luma p1–p99 span | 20.4 | **24.5** |
| clipped pixels (>250) | 0.00 % | **0.00 %** (a rejected V3.0 build hit 6.07 %) |
| crushed shadows (<10) | 9–29 % | **11–30 %** (matches V2 — nothing crushed) |
| spoken lines | 8 (28.0 s of voice) | **5 + button** (17.4 s), three 2–3.5 s wordless holes |
| hook | slow iris open | **2f black → 6f money-shot tease → iris**, text at 0.4 s |
| motif | arpeggio texture | **D–F–A–C hook**, answered inside the vacuum, closed on the slab |
| grade | shadow lift `0/0.062` | `0/0.050 0.30/0.372 0.68/0.735` — V2's richness, plus shape |

---

## 1. Story & shot lock (13 shots / 12 cuts)

| # | Shot | Frames | Time | Content |
|---|------|--------|------|---------|
| 01 | IRIS COLD OPEN | 0–40 | 0.00–1.33 | **2 f black → 6 f strike tease (f505, +0.22 EV, clip-free) →** the animal holds in the void; plates crack open on *"Look."* (type lands at 0.40 s) |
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
* **V3 wordless holes** at `10.50–14.00` (bed ×0.09), `18.45–21.50` (×0.15), `26.20–29.34` (×0.22),
  each with 0.28 s ramps — this is where the 6 LU of dynamic range comes from.
* **V3 motif** `D5–F5–A5–C6` at 0.90 s on glass marimba, answered `A5–F5` inside the vacuum at
  13.62 s, closed on the low `D2–A2` under the final braam.
* Result: **−14.6 LUFS, −2.6 dBTP, LRA 6.0 LU, line spread 3.32 dB, hiss −53.4 dBFS**.

Narrator: `voice-00`, 1.000× (no time-stretch), **6 lines**, last word at 29.76 s:
`Look.` (0.30) · `Half a billion years ago…` (1.10) · `Meet Anomalocaris…` (6.20) ·
`Beneath its head sat an iris…` (14.00) · `Vanished into black stone.` (21.50) · `Gone.` (29.34).

## 3. Kinetic typography

The only ink on screen. Eleven curated cards (`CARDS` in `director_cambrian.js`) replace subtitles:
each masks up from its baseline, compresses its tracking into place, and lands on a musical event.

`LOOK.` (0.24) → `508,000,000 YEARS AGO` → `ANOMALOCARIS` → `RAPTOR CLAWS` → `24,240 LENSES` →
`32 PLATES` → `FIVE EYES` → `VANISHED` → `INTO BLACK STONE` → `GONE.`
plus the end title **CAMBRIAN GENESIS / THE DYNASTY THAT BUILT US** at 28.15 s.

No HUD, no callouts, no readouts, no progress bars.

## 4. Visual engine

| File | Purpose |
|------|---------|
| `page_cambrian.html` | Renderer bootstrap, raw-RGBA WebSocket streaming, optical pass, HUD compositing |
| `world_cambrian.js` | Abyss dome, caustic shafts, soft god-ray cones, shale seafloor, black smokers, snow, shoal, three creature rigs, burial system, fossil plate, `setStaging()` light control |
| `surface_cambrian.js` | **Cambrian Surface** — custom GLSL material (half-lambert abyssal key, procedural pores/strata, Fresnel rim, photophores, exp² water fog, filmic shoulder) |
| `director_cambrian.js` | 13-shot choreography + `choreoAt()` creature performance + camera rig + kinetic type |
| `voice-lock-cambrian.json` | Frame lock: 6 lines, 33 word alignments, 900-frame `[sub, trans]` GPU audio envelope, 14 impacts, 41 beats |

Post: `createImaxOpticalPass` — Vogel-spiral DoF, dual-kawase bloom, chromatic aberration, directional
motion blur, ACES, grain.

## 5. Render & QA

```bash
node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
  --page /projects/cambrian-genesis-3d/page_cambrian.html \
  --mode full --w 1280 --h 720 --frames 900 --workers 2 --chunk 90 \
  --export-dir exports/cambrian-genesis-3d --build-dir /tmp/cambrian_v3_build \
  --audio /tmp/cambrian_v3_build/cambrian_master_v3.wav \
  --out-name Cambrian-Genesis-III-30s-IMAX.mp4
```

Grade (high-contrast, keeps true black at true black):

```bash
ffmpeg -i raw.mp4 \
  -vf "curves=all='0/0.050 0.30/0.372 0.68/0.735 1/1',eq=contrast=1.05:saturation=1.15" \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -colorspace bt709 -c:a copy -movflags +faststart out.mp4
```

Forensic QA (`forensic_qa_sdk.verify_imax_mp4`, 900 frames, 12 cuts, vacuum window `[13.2, 13.54]`,
`max_line_spread_db=9.6`, `max_hiss_floor_db=-42`):

V3.1 passes `designed_black_frames={0,1,898,899}` (cold-open and loop-out only), so authored black
is not read as a dropout.

| metric | V2 | **V3** |
|---|---|---|
| decoded frames | 900 / 900 | **900 / 900** |
| min luma (non-designed) | 13.57 | **11.85** |
| frame luma span (p1–p99) | 20.4 | **24.5** |
| clipped pixels | 0.00 % | **0.00 %** |
| A-B-A spikes | 0 | **0** |
| integrated loudness | −14.4 LUFS | **−14.6 LUFS** |
| true peak | −2.5 dBFS | **−2.6 dBFS** |
| vacuum window | −50.3 dBFS | **−57.2 dBFS** |
| VO line spread | 2.54 dB | **3.32 dB** |
| stationary hiss | −46.2 dBFS | **−53.4 dBFS** |
| loudness range | 2.2 LU | **6.0 LU** |

## 6. Deliverables

| File | What |
|------|------|
| `Cambrian-Genesis-III-30s-IMAX.mp4` | the film (graded master) |
| `Cambrian-Genesis-III-Poster.jpg/.png` | 1280×720 key art (frame 430 + typography) |
| `Cambrian-Genesis-III-QA-Sheet.jpg` | 13-shot forensic contact sheet with metrics header |
| `Cambrian-Genesis-3D-Captions.srt/.vtt` | word-locked captions, regenerated for the 6-line V3 VO |
| `UPGRADE-V3.md` | the research + diagnosis document that produced this cut |
| `punch_up_master_v3.py` | additive remaster study (sub-drop bus) used to prove the LRA ceiling |
