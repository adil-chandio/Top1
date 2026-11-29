# Volume 05 — Monarch V8.0 Autonomous Ultra & Chaos Cinema Architecture

Monarch V8.0 upgrades the studio engine across **6 core production pillars** to eliminate every optical, volumetric, biomechanical, camera, acoustic, and narrative failure mode identified during forensic V7 production audits.

---

## 1. True `HalfFloatType` Linear HDR + Three.js `r170` Rec.2020 AgX Optical Pipeline (`postfx_imax_sdk.js`)
- **Root Cause Eliminated**: Legacy `UnsignedByteType` render targets clipped HDR highlights `> 1.0` and `sampleLinear` squared already-linear Three.js `r170+` colors (`s * s`), creating a `gamma 4.4` shadow/sky crush (`#0B3B4B` ocean crushed to pitch-black `RGB(2,14,22)`).
- **V8 Standard (`createUltraOpticalPassV8`)**:
  - Uses `THREE.HalfFloatType` scene, volumetric ping-pong, and half-resolution bloom targets.
  - Executes pluggable `preOpticPasses` (Underwater Snell's Window / 28-step God-Rays & Raymarched 3D Chaos Volumes) in pure scene-referred linear HDR *before* Bokeh DoF, Anamorphic Bloom, and Tone Mapping.
  - Applies exact Rec.2020 Troy Sobotka **AgX** (`agx`, `agx_punchy`, `agx_golden`) with `pow(2.2)` perceptual decode -> `LINEAR_REC2020_TO_LINEAR_SRGB` -> final `sRGB`, plus loop-periodic Interleaved Gradient Noise (`IGN`) film grain.

## 2. Physical Underwater Snell's Window, World-Space Caustics & Sky/IBL (`environment_ocean_sky_v8.js`)
- **Overhead Snell's Window (`48.6°` critical cone, `IOR 1.333 -> 1.0`) + Total Internal Reflection (`TIR`)**: Underwater cameras looking upward or horizontally ALWAYS see refracted sunlit sky inside Snell's cone and shimmering turquoise TIR wave facets outside it — never black outer space above water.
- **28-Step Depth-Reconstructed Volumetric Sunbeams + Beer-Lambert Extinction**: Reconstructs world coordinates from `rtScene.depthTexture`, marches 28 IGN-jittered steps, projects each step along `uSunDir` to `y = uSurfaceY`, and evaluates the shared Voronoi/wave caustic field.
- **3D Current-Sculpted Mineral Seabed + `injectWorldCausticsV8`**: Projects RGB prism-dispersed caustics onto both sandy/ochre seabed ripples and dorsal surfaces of swimming `.glb` creatures.
- **Procedural PMREM HDRI IBL (`bakeProceduralIBLV8`)**: Ensures every scene (`marine_shallows`, `misty_alpine`, `arid_canyon`, `volcanic_chaos`, `macro_specimen_lab`) binds a rich 360° `scene.environment` reflection map.

## 3. Raymarched 3D Chaos & Volumetric Disasters (`chaos_vfx_v8.js`)
- Replaces fake 2D `PointsMaterial` polka-dot sprites with **depth-occluded 36-step 3D raymarched volumetric plumes** (`turbidity_mudslide`, `pyroclastic_eruption`, `haboob_dust_wall`, `hydrothermal_black_smoker`, `blizzard_whiteout`):
  - 4-octave curl-warped billow FBM + 5-tap exponential light-march self-shadowing + Wrenninge/Schneider 3-octave multi-scattering + Beer-Powder (`1 - 0.55 * exp(-d * 8.5)`) + 1900K blackbody magma incandescence (`plumeMode = 1` rising Plinian columns & `plumeMode = 0` gravity-current avalanches).
- **`createSafeDebrisAvalancheV8`**: Wraps normalized `1.0m` `.glb` clasts inside an outer scale-multiplying holder so `.scale.set()` can never overwrite inner `.glb` normalization.

## 4. Universal GLTF Decoder, Analytical Skeleton Two-Bone IK & Palm-Socket Prop Lock (`biomech_ik_locomotion_v8.js`)
- **`createUniversalGltfLoaderV8(renderer)`**: Pre-wires KTX2/BasisU, Draco, and Meshopt WASM decoders automatically.
- **`normalizeGlbSafeV8`**: Evaluates `mixer.setTime(0)` *before* `Box3` bounds calculation and isolates normalization inside `NormalizedInnerHolderV8`.
- **`solveSkeletonTwoBoneIKV8` & `attachPalmGripSocketV8`**: Axis-agnostic world-vector quaternion solver (`parentWorldQuat^-1 * deltaWorldQuat * boneWorldQuat`) + 4-iteration fixed-point wrist-to-palm offset compensation (`< 0.5 mm` residual error!) + anatomical finger-curl fist grip (`curlHandFingersGripV8`). Tools sit locked inside closed hands with zero floating-prop bugs.
- **`createSplineLocomotionV8`**: Advances swimmers/creatures along 3D Catmull-Rom curves with curvature banking roll, burst-and-coast propulsion, S-wave body undulation, and `sampleFloorY` floor clearance.

## 5. Deterministic Cinema Camera Rig (`cinema_camera_rig_v8.js`)
- Provides `log_push` geometric zoom (`exp(mix(log(d0), log(d1), u))`), `subject_pursuit`, multi-harmonic lens-scaled operator float (`underwater_housing`, `steadicam`, `handheld_doc`, `macro_slider`, `chaos_trauma`), quadratic seismic trauma impulses, dynamic subject rack-focus, and 180° shutter screen-space `motionVec`.

## 6. Multi-Band Physical Foley, Gap-Swell Ambience & Automated QA Gatekeepers
- **`audio_chaos_eargasm_v8.py`**:
  - 3-band physical synthesis (`sub thump + modal material resonators + < 12ms HF Hertzian snap`) delivering `>= -10 dBFS` `> 450 Hz` strike clarity while keeping stationary hiss `<= -45 dBFS`.
  - `compute_gap_swell_envelope_v8`: Swells world ambience & score UP inside inter-VO pauses so pauses breathe cinematically (`>= -31.5 dBFS`, zero dead `-39 dB` holes) while preserving `-240 dBFS` Villeneuve pre-twist vacuums.
- **`script_retention_linter_v8.py` & `visual_physics_gatekeeper_v8.py`**:
  - Deterministically blocks textbook/date cold-opens, enforces `ABT` (`And-But-Therefore`) causal pivots + bilingual English & easy Roman Urdu script presentation, and audits rendered frames for overhead underwater luminance, tonal contrast, and shot motion liveness.
