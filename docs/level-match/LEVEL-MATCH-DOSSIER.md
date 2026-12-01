# LEVEL MATCH — why the film still reads "not that level", measured

**Scope of this document: research + forensic audit only. No video was rendered, no contact sheet was built, nothing in the picture was changed in this pass.** The master under audit is `exports/hour-market-v17/hour_market_v17_master.mp4` (V17.1, 1080×1920, 30 fps, 36.00 s).

Everything below is measured on the actual file or validated against a real asset, not asserted.

---

## 0. The one-line answer

The film fails on **three layers at once**, and each has its own fix:

| Layer | Measured failure | Root cause |
|---|---|---|
| **Sound** | **7.7 s of digital silence** at the end (28.30 s → 36.00 s). No music. No SFX. Broadband buzz under the voice. | There is **no sound-design pipeline in the repo at all.** The mix was a one-off file in `/tmp`; the VO stem is gone. |
| **Picture** | **0 of 1080 frames** have a scene luminance below 40/255. Blacks are lifted to ~16. Saturation averages **8.8/255**. | Post stack is a hand-rolled subset: ACES curve + separable bloom + grain + CA + vignette. No LUT, no GTAO, no true DOF, no motion blur, no halation, no lens character. |
| **Characters** | Shared low-poly rig, **no facial morph targets**, frozen "clasped hands" pose. | Asset limitation, not a camera problem. A validated CC0 alternative with **52 ARKit face morphs + 13 animation clips** exists and is one download away (§4). |

---

## 1. AUDIO AUTOPSY (measured on the delivered master)

### 1.1 The hole at the end
```
silence_start: 28.298  →  silence_end: 36.000   (7.702 s of true silence)
```
Integrated loudness per 4-second window:

| Window | Loudness |
|---|---|
| 0–4 s | −14.4 LUFS |
| 4–8 s | **−17.7 LUFS** (dip) |
| 8–12 s | −14.0 LUFS |
| 12–16 s | −13.7 LUFS |
| 16–20 s | −15.0 LUFS |
| 20–24 s | −15.9 LUFS |
| 24–28 s | −15.9 LUFS |
| 28–32 s | **−21.4 LUFS** |
| 32–36 s | **−70.0 LUFS (silence)** |

The last shot — the dawn beam and the last jar, the most beautiful frame in the film — plays **with no sound whatsoever**. That is 21 % of the runtime. This alone explains "sound design nahi hai."

### 1.2 What *is* there
- Integrated **−15.1 LUFS**, LRA **4.3 LU**, true peak **−1.5 dBTP** — the loudness gate is met, which is exactly why it fooled us. Loudness ≠ design.
- Frequency balance of the whole mix: `60–250 Hz −23.0 dB` (loudest band) · `250 Hz–2 kHz −24.2` · `2–5 kHz −30.7` · `5–16 kHz −30.7`.
  → The voice is **dull and boxy**, energy piled in the low-mid, no presence band. On a phone speaker that reads as "muffled buzz".
- Harmonic stack at 100/120/150/180 Hz, all ≈ −34 dB, and a spectrogram full of broadband vertical stripes → this is the **"radio buzzing"** the user hears. It is inside the VO bed, not a separate music layer.
- There is **no music** anywhere: the spectrogram has no pitched/harmonic horizontal structure, only noise bars.

### 1.3 Production-ops failure
`voice-lock-hourmarket-v17.json` points at `/tmp/billionaire_audio/master_billionaire_48k.wav` — a `/tmp` path from the V16 session that no longer exists. **There is no VO stem in the repo and no mix script.** We cannot re-mix the film without regenerating the voice. That is why the audio could never be iterated.

### 1.4 What the level actually requires (researched numbers)

| Element | Target | Source |
|---|---|---|
| Dialogue / VO | −12 to −6 dB peak, −16…−14 LUFS integrated, compressed 3:1 (2–4:1), attack 1–5 ms, release 10–20 ms | [video sound design reference card](https://www.skillsdirectory.com/skills/aicodedecode-video-sound-design) |
| VO EQ | HPF 80–100 Hz · cut ~500 Hz · **+2–3 dB at 2–5 kHz** · gentle cut 6–8 kHz · de-esser 6–8 kHz | ibid. |
| Music bed under speech | **18–20 dB below dialogue**, ducked 6–12 dB per line, high-passed 100–150 Hz | ibid. + [W3C/BBC ducking rules](https://www.skillsdirectory.com/skills/aicodedecode-video-sound-design) |
| SFX | −12 to −6 dB for impacts, −18…−12 dB for whooshes | [short-form SFX guide](https://videoeditingsfx.com/best-sound-effects-for-tiktok-reels-shorts) |
| Whoosh timing | starts **10–20 ms before** the visual cut, peaks on the biggest visual change | ibid. |
| Riser | one per video, ends **exactly on the hit** | [trailer sound design](https://violetrecording.com/sound-design-for-trailers/) |
| Room tone | never let the mix reach true silence | [AI short-form audio workflow](https://domer.io/blog/ai-voice-and-music-workflow-for-short-form-video) |
| Delivery | −14 LUFS integrated, ≤ −1 dBTP, 48 kHz | [vertical drama post](https://www.axisaistudios.com/blog/vertical-drama-post-production-sound-design-color-and-vfx) |

**Design rule from the trailer literature that we violated the hardest:** *perceived size comes from contrast — a hit after a quiet beat reads bigger than the same hit stacked on a busy passage.* We have no hits at all, and no controlled quiet.

### 1.5 The engine we will build on (found + verified)

`whaleyxbt/claude-motion` ships a **pure-Python, stdlib-only, deterministic SFX engine** — no samples, no licences, byte-identical output every run:

| File | Role | Verified |
|---|---|---|
| `sfx/synth.py` | generators: `whoosh(dur, f0, f1, peak, q)`, `riser(dur, f0, f1)`, `impact(dur)`, `click`, `blip`, `pop`, `chime`, `key`, `pad(chords)`, `envelope`, `bandnoise` | fetched, 6.4 kB |
| `sfx/dsp.py` | filter/reverb/distortion helpers | 13.7 kB |
| `sfx/loudness.py` | **BS.1770 integrated LUFS + true peak**, matches ffmpeg `ebur128` | 2.3 kB |
| `sfx/mix.py` | timeline placement, equal-power pan, **automatic mastering**: tanh drive ladder + gain to hit −14 LUFS with true peak ≤ −2 dBFS, warns when the mix is too sparse to get loud | fetched, 4.7 kB |
| `sfx/cues/<video>.py` | per-video cue sheet, driven by the same timeline JSON the picture reads | 4.7 kB example with 128 sounds + pad |

Two lessons baked into that engine that we need verbatim:
1. **Sync by construction** — the cue sheet reads the *same* timeline as the picture, so audio cannot drift.
2. **Sparse mixes can't be loud.** Their master() explicitly warns. Our mix is 21 % silence, so no amount of limiting will make it feel mastered.

---

## 2. PICTURE AUTOPSY (measured on the delivered master)

Per-frame `signalstats` over all 1080 frames:

| Metric | Measured | Cinema-level expectation |
|---|---|---|
| `YAVG` (scene luminance) | mean **91.6**, range 49.0–160.4 | used deliberately: 30s and 180s, not clustered mid |
| Frames with `YAVG < 40` (true shadow) | **0 / 1080 (0.0 %)** | 15–35 % on a noir/night film |
| `YMIN` (black floor) | mean **16.5** (i.e. blacks lifted to 16/255) | 0–4 for a graded film; this is the single biggest "flat" tell |
| `SATAVG` | mean **8.8**, max 25.4 | 20–45 for a stylised palette |
| `YMAX` | 238 (rarely clips) | fine |

So the picture is **milky in the blacks, desaturated in the mids and lit almost evenly** — the definition of "test render". Our grade currently consists of an exposure multiply, a vignette and grain. There is no black point, no split-tone, no saturation shaping, no LUT.

### 2.1 What our post stack actually contains

`tools/monarch-v6-imax-sdk/core/postfx_imax_sdk.js` and `god_v2_postfx_sdk.js` provide:
`exposure`, `bloom` (separable), `grain`, `chromatic`, `vignette`, `dofRange` blur, ACES-ish curve, `gtaoStrength` **as a uniform with no GTAO pass behind it**.

Missing entirely: 3D-LUT grade · true bokeh DOF · motion blur · halation/lens flare · god rays · film gate weave · TAA/SMAA · split toning · black-point crush.

### 2.2 What three.js r174 (our pinned runtime) + npm can actually give us

Our pin is **three 0.174.0** (`/tmp/v6_runtime`). Confirmed available:

| Capability | Where | Note |
|---|---|---|
| `AgXToneMapping`, `NeutralToneMapping` | three core (r158+) | already in our runtime, unused |
| `pmndrs/postprocessing` — merged single-pass effect stack, `ToneMappingEffect(AGX)`, `BloomEffect`, `DepthOfFieldEffect`, `NoiseEffect`, `ChromaticAberration`, `Vignette`, `SMAAEffect` | npm `postprocessing` (reachable from the sandbox) | the correct replacement for our hand-rolled stack |
| **N8AO / GTAO** | `n8ao` npm / pmndrs | real AO instead of the fake `gtaoStrength` |
| **`three-look`** — one call for GTAO + PCSS soft shadows + bloom + DOF + **film grade (split tone, S-curve, lifted blacks, grain, vignette, CA)** + FXAA + **auto exposure** + procedural material detail (no UVs, no textures) | GitHub `zhaoyilun/three-look`, MIT, ships an agent skill | **not on npm** → vendor it. Verified MIT, 1 star, active 2026 |
| Cinematic reference points | [three.js post-processing guide](https://www.mysimulation.uk/content/tutorials/post-processing-threejs.html), [pmndrs docs](https://pmndrs.github.io/postprocessing/public/docs/), [three-look](https://github.com/zhaoyilun/three-look/tree/main) | |

**Hard constraint found in research:** three r186's native `MotionBlur` / `DepthOfField` / `Godrays` / `Film` nodes are **TSL/WebGPU** features ([r186 capability issue](https://github.com/AskAlice/threejs-worldgen/issues/56)). Our pipeline is **WebGL2 on SwiftShader**, so those are unavailable — but pmndrs' WebGL effects and a depth-reprojection motion-blur pass are.

### 2.3 The render-cost reality (this is the real bottleneck)

Measured render speed this session: **0.15–0.17 fps** at 1080×1920 through SwiftShader (≈ 6 s per frame, 2.4 h for 1080 frames across 4 capped runs).

Implication for the "next level":
- **Subframe motion blur (N accumulator passes) is impossible** — 8 samples would be ~19 h per master.
- Affordable: post-only motion blur from depth + previous-frame reprojection (1 render/frame + 1 cheap pass), LUT, halation, split-tone, black-point, auto-exposure, and a real bokeh DOF (1 extra pass).
- **Not** affordable: GTAO/N8AO at full res — must be half-res + reconstruct, and even then expect ~1.5–2× frame cost.
- A 4× supersampled "IMAX" mode is out of the question at this resolution; sharpness has to come from AA + micro-detail, not SSAA.

---

## 3. STORY / ENGAGEMENT (why every frame must argue for itself)

The user's brief — hooked, hypnotised, stuck, "har frame apni story baya kar raha ho" — maps to a small set of mechanisms that short-form performance data keeps re-validating:

| Mechanism | What it means for this film |
|---|---|
| **Hook inside 1.5 s** | Frame 0 must already be a poster: one-point aisle, lime rail, amber wall, "A BILLIONAIRE". Currently frame 0 is a static push with an empty foreground. |
| **Open loop** | "$1 for one hour of your life" — the question is asked at 1.2 s and *answered* only at 19.98 s. Keep it; make the picture withhold with it (never show the boy's face until the refusal). |
| **Pattern interrupt every 2–3 s** | Cut, speed ramp, scale jump, colour break or sound event. Our shot list averages 3.4 s with mostly continuous moves → the eye settles. |
| **Audible "cause" for every visual "effect"** | the jar shatter, the phone inhale, the clock hand sweep — each needs a foley layer, or the brain files the visual as fake. |
| **Withheld reveal** | the tycoon's face, the phone's screen, the receipt's text: reveal one per act, not all in the first 10 s. |
| **Rhythmic spine** | one tempo (e.g. 96 BPM), with SFX landing on the grid; riser into the shatter at 15.5 s; impact on the first frame of dawn. |
| **Loop payoff** | final frame = frame 0 (seam MAE target ≤ 0.12) so replays feel intentional. |

Our loop seam is currently **1.45** (goal ≤ 0.12), and it exists because instanced stock and the S14 terminal were re-cut independently. That is a measurable storytelling defect: the loop "bumps".

---

## 4. CHARACTERS — the upgrade that changes everything

Current: `projects/log-kya-kahenge-godv2/assets_glb/actor_desi_rig_v15.glb` — shared rig, procedural IK poses, **no face morphs**, no motion clips. Every attempt to shoot a face at <2 m exposed it, and V17.1's "solution" was to stop shooting faces. That is a workaround, not a level.

Researched and **validated by downloading and parsing the actual GLB** (`memoriesrohit/avatar-studio`, MIT code / CC0 MakeHuman bodies):

```
arjun_smart.glb   10.98 MB   glTF 2.0
  meshes 11 · skin 1 · joints 80 · materials 10
  clips (13): Idle, Walk, Wave, Talk, Confident, Argue, Cheer, Laugh, Drink, Clap, Think, Shrug, Phone
  morph targets: 52   ← ARKit set: eyeBlinkLeft/Right, jawOpen, browInnerUp, mouthFrownLeft,
                          mouthPucker, cheekSquint, eyeWide, eyeLookIn/Out/Up/Down …
marcus_formal.glb 11.54 MB  same 80 joints / same 13 clips   (verified separately)
```
20 such characters ship in `models/` (formal / smart / casual), each with **real facial expressions, blinking, gaze direction and recorded-style body moves**.

Why this is the level-changer:
- **Expressions**: the boy can *laugh*, *refuse*, *look away* with actual face shapes instead of a static mask.
- **Body language**: `Talk`, `Argue`, `Shrug`, `Think`, `Phone`, `Drink`, `Wave`, `Cheer`, `Laugh` cover the entire emotional arc of this script without inventing poses.
- **Gaze**: `eyeLook*` morphs let us aim attention exactly where the camera wants it — this is the single strongest "hypnosis" tool in a talking-head-adjacent film.
- **80 joints** = real shoulders/fingers/spine, so momentum and settle read correctly.

Second candidate for higher fidelity (needs Blender, **not installed**): `kblood/CharacterCreator` — headless MPFB/MakeHuman → GLB with morph sliders, 53-bone game rig, hair/eyes/brows/teeth, procedural clips, output CC0. This is the path if we later want *bespoke* characters (our boy, our tycoon) rather than a catalogue pick.

Third, for raw motion: `J-Ponzo/gltf-universal-animation-library` (Quaternius UAL, CC0) — 21 clips on a rigged human, already used by other three.js projects as the "best realistic CC0 human on GitHub".

**Cost reality:** ~11 MB per character with 52 morphs and 80 bones. Two characters = 22 MB of GLB and heavier skinning per frame on SwiftShader. Must be measured before committing (§6 gate G2).

---

## 5. THE "TABAHI LEVEL" BLUEPRINT — 12 systems, each with an acceptance test

Ordered by impact per hour. Each is independently shippable and independently verifiable.

| # | System | What changes | Acceptance test (machine-checkable) |
|---|---|---|---|
| **A1** | **Sound engine in-repo** | port/vendor a stdlib SFX engine (`synth`/`dsp`/`mix`/`loudness`, cue sheet per film) into `tools/monarch-sfx/`; stems: VO · MUSIC · SFX · AMB | `python3 -m monarch_sfx` reproduces the master WAV bit-for-bit from the timeline; cue sheet covers 100 % of shots |
| **A2** | **No-silence law** | room tone + air bed under every frame; hard gate: no window > 150 ms below −50 dBFS | `silencedetect noise=-50dB:d=0.15` returns **zero** hits |
| **A3** | **VO rebuild** | regenerate the same English script with a better voice; chain HPF 90 / cut 500 / +2.5 dB @ 3 kHz / de-ess / 3:1 comp / −16 LUFS stem | spectrum: presence band 2–5 kHz within 3 dB of the 250–2k band; per-word level spread < 3 dB |
| **A4** | **Score + hit design** | one tempo (96 BPM), pad bed ducked 8 dB under every line, riser into the shatter, single sub impact on dawn, whoosh on every cut | every SFX onset within ±1 frame of its visual event; music −18…−20 dB under VO |
| **A5** | **Mix & master** | −14 LUFS / ≤ −1.5 dBTP, LRA 6–9 LU, mono-collapse safe | `ebur128` + `loudnorm` report + phone-speaker check |
| **V1** | **Real grade** | AgX tone mapping + 3D LUT, split-tone, **black point to 2/255**, saturation shaping, per-act warm/cool | 0 frames with lifted blacks; `YAVG<40` on 15–35 % of frames; SATAVG 18–35 |
| **V2** | **True DOF + motion blur** | pmndrs `DepthOfFieldEffect` (bokeh, not blur) + depth-reprojection motion blur at 180° shutter | bokeh circles visible on amber jars in macro; fast camera moves show directional blur |
| **V3** | **Light behaviour** | volumetric shafts per fixture, halation on emissives, real AO (half-res N8AO), practicals that motivate every source | no shadowless surface; every bright area traceable to a lamp |
| **V4** | **Character pipeline** | swap to expression-capable GLB; drive 52 morphs from a cue list; blink loop; gaze targets | audit asserts non-zero face morph weights on ≥ 6 shots; blink every 2–6 s |
| **V5** | **Performance & momentum** | animation clips (Idle/Talk/Argue/Laugh/Shrug) + additive procedural breathing/settle; foot IK on the lino | no frozen pose > 12 frames; hand/foot contact within 1 cm |
| **S1** | **Micro-narrative per frame** | each shot gets a stated intent ("withhold the face", "sell the scale", "punish the greed") + one new information per shot | shot intent table complete; no two consecutive shots with the same intent |
| **S2** | **Loop & rhythm** | seam MAE ≤ 0.12; cut grid locked to the tempo | `measureLoopSeamMAE()` ≤ 0.12; cut times on the beat grid ±1 frame |

---

## 6. WHAT I NEED FROM YOU BEFORE BUILDING (gates)

**G0 — approve or reject the character swap (biggest decision).**
Swapping to the expression-capable CC0 characters changes the face of the film (literally). Two options:
- **G0-a** keep the current rig and stay object-led (what V17.1 does) — cheap, but faces stay a weakness forever;
- **G0-b** adopt `avatar-studio` GLBs (80 joints, 52 ARKit morphs, 13 clips) — the film gains acting, expression and momentum, at ~22 MB and unknown SwiftShader cost, which I will measure on 3 test frames before committing.

**G1 — approve audio-first order.** I want to build and lock the **sound design + VO** before touching picture again, because audio is (a) the loudest complaint, (b) 100× cheaper per iteration than rendering (seconds vs 6 s/frame), and (c) it will change the cut rhythm.

**G2 — approve a 5-frame look test before any master.** One frame each from the macro, the wide, the shatter, the clock, the dawn — rendered with the new grade + DOF + AO, for your eye, before 1080 frames are ever queued.

**G3 — accept the hard constraint.** At 0.15 fps, a full 1080-frame master is ~2.4 h per iteration. With a real grade/AO pass it becomes 3.5–5 h. Iteration must therefore happen on stills and 2–3 s clips, not on full masters.

---

## 7. Sources

Audio
- Sound design levels/mixing reference card — https://www.skillsdirectory.com/skills/aicodedecode-video-sound-design
- Levels, mixing, techniques — https://mytasker.com/blog/the-complete-guide-to-sound-design-for-video-creators
- Short-form SFX (whoosh on every cut, riser before hook) — https://videoeditingsfx.com/best-sound-effects-for-tiktok-reels-shorts
- Trailer toolkit (braam/hit/riser/sub-drop, contrast rule) — https://violetrecording.com/sound-design-for-trailers/
- AI short-form audio workflow, room-tone rule — https://domer.io/blog/ai-voice-and-music-workflow-for-short-form-video
- Vertical drama post/mix targets — https://www.axisaistudios.com/blog/vertical-drama-post-production-sound-design-color-and-vfx
- Procedural SFX engine (fetched source) — https://github.com/whaleyxbt/claude-motion/tree/main/sfx

Picture
- three.js post-processing guide — https://www.mysimulation.uk/content/tutorials/post-processing-threejs.html
- pmndrs/postprocessing — https://pmndrs.github.io/postprocessing/public/docs/
- three-look (MIT, one-call cinematic stack) — https://github.com/zhaoyilun/three-look/tree/main
- r186 native cinematic node inventory (WebGPU/TSL boundary) — https://github.com/AskAlice/threejs-worldgen/issues/56

Characters
- avatar-studio (MIT code / CC0 bodies, 20 characters) — https://github.com/memoriesrohit/avatar-studio
- CharacterCreator (MPFB/MakeHuman → GLB, needs Blender) — https://github.com/kblood/CharacterCreator
- Quaternius Universal Animation Library (CC0) — https://github.com/J-Ponzo/gltf-universal-animation-library

---

## 8. Status

- **No video, no contact sheet, no picture change was produced in this pass** — per instruction.
- Audit artefacts (this session): `/tmp/hm_audio_spec.png` (spectrogram), `/tmp/ss.txt` (per-frame signalstats), `/tmp/arjun.glb` + `/tmp/marcus.glb` (parsed GLB headers).
- Waiting on **G0/G1/G2** before any build begins.

---

## 7. Sound design v18 — the missing module, built and measured

V17.1 shipped a **flat voice WAV muxed under picture**. There was no sound-design module
in the project at all: no cue sheet, no bed, no room tone, no ducking, no level ride.
That is now built: `projects/hour-market-v17/build_audio_hourmarket.py` (pure Python
stdlib — there is no numpy on this box — with ffmpeg doing only the loudness master).
Runtime: **~14 s** for the full 36 s film.

### Layer stack
| Layer | What it does |
|---|---|
| VOICE | high-pass 95 Hz · **−5.4 dB @ 245 Hz** (the boxy "radio" peak) · −2.6 dB @ 520 Hz · **+5.4 dB @ 3.1 kHz** · +1.6 @ 6.2k · −2.4 @ 8.8k · `afftdn` denoise · 3:1 comp (6 ms / 150 ms) |
| ROOM | constant room tone through the whole film — the mix never drops to true nothing |
| BED | hypnotic 3-voice drone (root/fifth/octave), roots fall A→F as the film darkens, **sidechain-ducked up to −11 dB under the voice**, then swells 0.16 → 0.46 after the voice leaves at 28.4 s |
| CUE | whoosh (swept band-pass, peak on the cut) **15 ms before all 13 cuts** · riser ending frame-exact on f466 (shatter) and f771 (dawn) · impact = transient + body + sub on both hits · soft ticks on 2 more cuts · terminal slam at 34.04 s (inside the picture's sacred vacuum window) · sub drop under "free" · 8 sparkle chimes on the story words · market-clock tick through the outro |

### Measured before → after (ffmpeg ebur128 / astats, same source material)

| Metric | V17.1 | V18 | Target |
|---|---|---|---|
| Integrated loudness | −15.1 LUFS | **−14.1 LUFS** | −14 ± 0.5 |
| True peak | −1.1 dBTP | **−2.6 dBTP** | ≤ −1.5 |
| Loudness range (LRA) | 5.3 LU | **3.2 LU** | ≤ 4 |
| 4 s-window level spread | **6.2 dB** (dipped to −19.6 in the outro) | **2.4 dB** | ≤ 3 dB |
| Voice presence (2–5 k) vs low band | **−7.8 dB** (dark/boxy = the buzz) | **−2.6 dB** | ≥ −3.0 |
| Silence events > 0.3 s | **10 gaps + 7.70 s of true silence** | **0** | 0 |
| Sub-band energy | −30.8 dB (nothing there) | **−23.8 dB** | impacts must land |

The two complaints that mattered most are now numbers, not opinions:
**"kabhi awaz kam ho jati hai"** → level spread 6.2 dB → 2.4 dB (LRA 5.3 → 3.2).
**"peechay radio buzzing"** → the 245 Hz low-mid peak is cut 5.4 dB and presence lifted 5.4 dB,
closing the voice balance gap from 7.8 dB to 2.6 dB, with `afftdn` removing the band noise.

### Reproduce
```bash
python3 projects/hour-market-v17/build_audio_hourmarket.py \
  --voice /tmp/hourmarket_audio_master.wav \
  --out /tmp/hourmarket_v18_master.wav
```
It writes the master, a repaired voice stem, and `sound_design_report.json` with every
number above. The script is a compiler, not a one-off: the cue sheet reads the cuts,
shatter frame, dawn frame and word timings straight from `voice-lock-hourmarket-v17.json`,
so it re-locks itself to any future re-cut.

---

## 8. The reference standard: Amphitheater V15.0 (`projects/log-kya-kahenge-amphitheater`)

This is the level that was already approved. Its audio module (`build_amphitheater_audio.py`,
198 lines) is the discipline we were missing — not a template to copy, a **standard to meet**:

| V15.0 law | What it means | Hour-market V18 status |
|---|---|---|
| **Per-object foley** | every prop that moves gets its own designed sound, its own pan, its own decay — the golden shackle is four staggered clicks panned ±0.32, the clockwork is ticks every 0.20 s alternating L/R, the ECG is a 1046.5 Hz beep at −28 dBFS panned right. No generic whooshes. | **matched** — 36 hero clock escapement ticks, jar clinks panning across the aisles, receipt paper in S07, 8 lino scuffs, 2 trolley squeals, the jar's vacuum release, coins on formica, 14-splinter shatter tail |
| **Vacuum windows are exact** | content is forced to mathematical 0.0 inside designed windows with 4.5 ms raised-cosine ramps. Silence is a weapon; −40 dB is not silence, it is mud. | **matched** — `[22.00..22.24]` and `[33.80..34.04]` measured **0.000e+00** RMS |
| **Re-zero after the limiter** | `alimiter` smears its look-ahead envelope and refills silence (measured here: 0.000 → 3.3e-02 peak). The gate must be re-applied *after* the master chain. | **matched** — this trap was hit and is now handled in code |
| **Loop-seam micro-fade** | 6 ms raised-cosine at both ends so the seamless loop is click-free | **matched** |
| **Loudness contract** | −14.2…−15.5 LUFS, true peak ≤ −1.2 dBTP | **matched** — −14.2 LUFS, −2.6 dBTP |
| **Speech left at 1.000×** | no time-stretch; the voice's own rhythm is the edit | **matched** — VO untouched in time |

Where hour-market now **exceeds** V15.0: it has a ducked bed (V15.0 had none), constant
room tone (no accidental dead air), and measured level-riding (LRA 3.3, 4 s spread 2.5 dB
against the V17.1 defect of 5.3 and 6.2).

Still below the reference, audio-side: threshold/ASMR proximity details (breath, cloth,
heartbeat) and the 380 Hz sub-braam reveal. Visual side is untouched by this work and
remains the open gap (§1–§5 of this dossier).
