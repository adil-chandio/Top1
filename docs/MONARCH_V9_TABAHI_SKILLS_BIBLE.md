# Monarch V9 Autonomous Ultra — Studio Skills, Eargasm Audio, 3D Realism & Retention Bible

## 1. Forensic Root-Cause Autopsy of V8 Defects (Never Repeat!)

### A. Audio Defects Caught in Math
1. **Voiceover Loudness Dipping / Pumping (`"Kabhi voice over awaz Kam horhi ha"`):**
   - **Root Cause 1 (FFmpeg `loudnorm` Silent Dynamic Fallback):** `audio_imax_dsp.py:master_ebu_r128_linear` wrote `pre_master` to `PCM_24` (hard-clipping transients `> 0 dBFS`) and invoked `loudnorm=I=-14.2:TP=-1.5:LRA=9:linear=true`. Whenever `measured_TP + offset > target_TP` or `LRA` is exceeded (`timeline_v8.json` showed `input_i: -13.95 -> output_i: -14.45 != -14.20`), FFmpeg **silently abandons `linear=true` and engages its 3-second sliding-window dynamic compressor**, pulling the narrator's voice down by `3–5 dB` after every loud impact or gap-swell!
   - **Root Cause 2 (Double Limiting at Mux):** Muxing with `-af alimiter=limit=0.708` (`-3.0 dBFS`) crushed a `-1.5 dBFS` master a second time.
   - **Root Cause 3 (Blind Pre-Master QA):** `vo_line_spread_db` measured `vo_bus` *before* mastering instead of auditing the final mastered WAV.
2. **Irritating Background Radio Buzzing (`"1 peeche radio buzzing sound arha ha"`):**
   - **Root Cause:** `synth_everglades_swamp_bed_v8` passed continuous stationary Gaussian white noise through `250–720 Hz` bandpass filters + `28 Hz` FM frog modulation + `24 Hz` granular skin-creak pulse trains (`45.02%` of total mix energy trapped in `80–250 Hz` mud!), while `compute_gap_swell_envelope_v8` pumped that filtered noise from `0.42` up to `0.95` on every `0.2s` word pause — creating an unmistakable AM-radio / walkie-talkie buzzing & breathing artifact.

### B. 3D Visual, Anatomical, Camera & Pacing Defects Caught
1. **Sub-Native `518p` Upscale Blur + `8-Bit` Clamped Post-FX:** Rendering 3D at `921x518` under sharp `1080p` HUD text + `THREE.UnsignedByteType` in `postfx_imax_sdk.js` destroyed micro-detail and specular highlights.
2. **Disconnected Primitive Anatomy & Abstract Proxies:** Open cheek air-gaps between primitive `TubeGeometry` jaws, deformed sphere "potato" prey instead of `.glb` mammal anatomy, rigid PVC-tube glottis instead of embedded muscular `rima glottidis`, and flat 2D pie-chart discs instead of real size-corrected 3D heads.
3. **Stale `9.0s–15.0s` Holds & Empty Voids:** Only `22` shots in `198.4s` (`S13 = 15.0s`, `S19 = 13.5s`) with zero `2.5–3.8s` visual state changes, zero 3D leader-line callouts, and empty black void backgrounds.

---

## 2. Installed V9 Studio Packages & Vendored CC0 Vaults

### Python Studio Audio DSP (`/tmp/py` via `bootstrap_v6_runtime.sh`)
- **`pedalboard==0.9.26`** (Spotify C++ studio EQ, Compressor, Limiter, Reverb, Filters — 32-bit float in-memory)
- **`pyloudnorm==0.2.0`** (ITU-R BS.1770-4 true integrated LUFS metering for 100% pure scalar mastering)
- **`soxr==1.1.0`** (VHQ phase-linear resampling & varispeed pitch-shifting)

### Node / Three.js Cinema Graphics & Physics (`package.json` & `/tmp/v6_runtime`)
- **`postprocessing@6.39.6`** (`HalfFloatType` single-pass merged HDR Bloom + AgX ToneMapping + Vignette + SMAA)
- **`n8ao@2.1.0`** (Contact-hardening Screen-Space Ambient Occlusion for crevices, teeth, scales, roads & props)
- **`three-mesh-bvh@0.10.0` + `three-bvh-csg@0.0.19`** (Real-time boolean 3D surgical/anatomical cutaway slicing)
- **`troika-three-text@0.54.0`** (Razor-sharp 3D SDF in-world anatomical/engineering leader-line labels)
- **`@dimforge/rapier3d-compat@0.21.0`** (Rust/WASM 3D rigid-body, joint, collision & debris physics)
- **`gsap@3.15.1`** (Precision speed-ramped beat choreography)

### Curated CC0 Studio Audio & 3D Asset Vaults (`tools/monarch-v6-imax-sdk/assets/`)
- **`audio_cc0_v9/` (`65` verified CC0 files, `8.8 MB`):**
  - `28` `48kHz / 24-bit WAV` cinema transitions, whooshes, zooms, risers, deep booms, mechanical clicks & HUD ticks from `wyzowl/sfx-kit` with exact `sync.at` and `under_voiceover_db` metadata (`sfx_catalog_v9.json`).
  - `12` real recorded wet biological slime/mucus, mud squelch, bubble, splash, organic swish & stream ambience clips from `CC0-Public-Domain-Sounds`.
  - `25` multi-sampled real upright piano (`INSPiano_Vel01/Vel02`) & fingerstyle nylon guitar (`INSGuitarNylon`) recordings across octaves from `facebookincubator/Meta-open-sound` (`CC0-1.0`).
- **`models_cc0_v9/` (`31` verified `.glb` models, `12 MB`):**
  - `anatomy/ScatteringSkull.glb` (Khronos high-detail anatomical skull)
  - `creatures/snake_rigged.glb` + 4 skeletal animations (`bite`, `coiled`, `idle`, `sidewinding`) + `fox_rigged.glb` (`Mesh2Motion` CC0)
  - `humans/fern_mannequin.glb`, `scientist_doctor.glb`, `human_base.glb` + 6 human mocap clips (`walk`, `idle-talking`, `confused`, `angry`, `crouch-idle`, `crouch-walk`) (`Mesh2Motion` CC0)
  - `city_roads/*.glb` (`15` modular asphalt roads, crosswalks, intersections, research center, hospital, high-rise, car, electric car, bus, ambulance, power pole, trees from `kayquer/kit-cidade-lowpoly` CC0)

---

## 3. Reusable V9 Modules & Retention Architecture

1. **`tools/monarch-v6-imax-sdk/python/audio_monarch_eargasm_v9.py`:**
   - `process_sacred_dialogue_clip_v9`: Locks every narrator clip to `-15.5 LUFS` with `85 Hz` HPF, `255 Hz` mud cut, `3.25 kHz` presence boost, and gentle `2.4:1` leveling.
   - `build_smooth_speech_activity_mask_v9`: Bridges inter-word gaps `<= 0.55s` so music/ambience **never pumps between words**.
   - `SfxVaultV9.place_synced`: Exact `start = moment_s - sync.at / rate` placement + automatic `under_voiceover_db` attenuation ONLY on the SFX clip.
   - `AcousticScoreEngineV9`: Real multi-sampled acoustic piano & nylon guitar documentary motifs with `195 Hz` HPF voice-chest clearance + `pedalboard.Reverb`.
   - `master_pure_scalar_bs1770_v9` & `verify_eargasm_master_v9`: Pure scalar BS.1770-4 loudness normalization (`0.00 dB` VO pumping!) + post-master audit of VO spread (`<= 1.85 LU`), `150–1200 Hz` radio-buzz floor (`<= -44 dBFS`), `2.5–8 kHz` hiss floor (`<= -50 dBFS`), and `80–250 Hz` mud share (`<= 35%`).
2. **`tools/monarch-v6-imax-sdk/core/organic_sss_cutaway_v9.js`:**
   - `createStudioSoftboxEnvV9`, `createOrganicTissueMaterialV9` (blood-warm wrap SSS + `IOR 1.4` wet mucosa), `performAnatomicalCSGCutawayV9` (`three-bvh-csg`), `createHdrPostPipelineV9` (`HalfFloatType` + `N8AO` + `AGX` + `SMAA`).
3. **`tools/monarch-v6-imax-sdk/core/physics_momentum_peristalsis_v9.js`:**
   - `SecondOrderSpringV9` / `SecondOrderVec3V9`, `FollowLeaderSpineChainV9`, `createPeristalticSkinTubeV9` (continuous zero-gap throat bolus bulge + `+43%` inter-scalar skin exposure + embedded floor-of-mouth `rima glottidis` slit-valve), `createCharacterAliveControllerV9`, `createRapierPhysicsWorldV9`.
4. **`tools/monarch-v6-imax-sdk/core/world_stage_callout_v9.js`:**
   - `createDocumentaryStageSetV9` (`surgical_biomech_studio`, `urban_road_corridor`, `wetland_depth_diorama` with Fresnel water) & `create3DCalloutPinV9` (`troika-three-text` SDF 3D leader-line pins).
5. **`tools/monarch-v6-imax-sdk/core/cinema_camera_director_v9.js`:**
   - `createActiveCameraDirectorV9` (`infinite_medical_zoom`, `whip_pan_match`, `isometric_diorama_glide`, `low_angle_scale_monument`).
6. **`tools/director-producer-os/validators/retention_psychology_gatekeeper_v9.py`:**
   - `audit_storyboard_retention_v9` enforcing `0.0s` mid-action cold open, `<= 4.2s / 5.5s` visual state cadence, midpoint open-loop curiosity retention ("Withheld Piece"), native `1080p` `HalfFloatType` + PMREM IBL, grounded stages, physical cause-and-effect visuals, and Sacred-VO pure-scalar audio mastering.
