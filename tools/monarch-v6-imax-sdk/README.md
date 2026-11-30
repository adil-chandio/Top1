# Monarch V13.0 Invincible God-Mode 3D Cinema SDK (`tools/monarch-v6-imax-sdk`)

Production-hardened Autonomous 3D Cinema Engine for **every `9:16` Short (`1080×1920`) and `16:9` Documentary (`1920×1080`)** in `Top1`:
- **V13.0 World-Space Analytical Two-Bone IK & Automated Biomechanics Auditor (`core/biomechanics_ik_garment_sdk.js`)**
- **V13.0 Exact Body-Shell `THREE.SkinnedMesh` Wardrobes + Planar Alpha-Cutout Tailoring (`9` built-in genre presets + custom palettes)**
- **V13.0 Cubic-Bezier Shot Velocity Curves, Organic Handheld Camera Physics & Stateful Thermal Steam (`core/cinematic_camera_env_sdk.js`)**
- **V12.0 GOD V2 `RGBA16F` Half-Float Linear HDR + 8-Tap `GTAO` + Physical `SSS`/Sheen + 6 Dual-FBO GPU Seam Transitions (`core/god_v2_postfx_sdk.js`)**
- **V12.0 Exact 3D Voronoi Fracture + `240 Hz` `cannon-es` Sub-Frame Bullet-Time + Curl-Noise Volumetrics + Zero-Box Spatial Callouts + Vocalized 24K Gold Arabic & Multi-Font Kinetic Typography (`core/god_v2_vfx_fracture_sdk.js`)**
- **V12.0 3D Binaural Haas Spatializer + Schroeder Velvet Convolution Reverb + Zero-Hiss Eargasm Mastering (`python/audio_spatial_v12.py`, `python/audio_eargasm_v7.py`, `python/word_aligner_v10.py`)**
- **Parallel Raw-RGBA WebSocket Renderer (`--crf 21.5` master quality) + Streaming O(1)-RAM Decoded-MP4 Forensic Validator (`cli/render_imax_ws.mjs`, `python/forensic_qa_sdk.py`)**

## Quick Start for Any New Video Project (Any Topic / Any Script!)

1. **Bootstrap `/tmp` GPU + SwiftShader WebGL + Luxury/Arabic Fonts + `cannon-es` + Python Audio DSP:**
   ```bash
   bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh
   ```
2. **Import directly from `/tools/monarch-v6-imax-sdk/index.js`:**
   ```js
   import {
     // Core Lighting, Shadows & Rigged Humans
     SHARED_LIGHT_UNIFORMS,
     createTexelSnappedShadowRig,
     createGroundContactAO,
     BUILTIN_HUMAN_GLBS,
     loadRiggedHumanActor,
     // V13.0 World-Space Biomechanics, Gate 3.5 Auditor & Skinned Wardrobes
     solveTwoBoneIKPositions,
     solveActorLimbIKWorld,
     solveHeadGazeWorld,
     applyProceduralHumanLife,
     poseCharacterSeatedIK,
     poseCharacterStandingIK,
     auditActorBiomechanicsWorld,
     attachSkinnedCulturalGarments, // presets: 'elder'|'groom'|'bride'|'child'|'mourner'|'executive'|'scientist'|'casual_modern'|'stoic_monk' or custom object
     // V13.0 Camera Curves & Stateful Environment VFX
     CinematicCurves,
     evalCubicBezier3D,
     evaluatePhysicalCameraRig,
     createThermalSteamWisps,
     createShaadiMarigoldBackdrop,
     // V12.0 GOD V2 RGBA16F HDR, GTAO, SSS/Sheen, Volumetrics & Typography
     makeGodV2Material,
     createGodV2CinemaComposer,
     createDepthOccluded3DTitleGodV2,
     inspectFrameSilhouetteGate,
     loadGodV2LuxuryAndArabicFonts,
     createCurlNoiseVolumetricField,
     drawGodV2SpatialCallout,
     drawGodV2KineticTypography,
     drawGodV2PosterCover,
     // 240 Hz Sub-Frame Physics Interpolation
     warpBulletTimeFrame,
     sampleSubframeRigidBody,
   } from '/tools/monarch-v6-imax-sdk/index.js';
   ```
3. **Run Gate 3.5 Biomechanics Audit + Multi-Pass `preflight` Inspection (`read_file`) BEFORE `--mode master`:**
   ```bash
   node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
     --page /projects/<slug>/page.html --mode preflight --w 1080 --h 1920 --frames <N> ...
   node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs \
     --page /projects/<slug>/page.html --mode master --crf 21.5 --w 1080 --h 1920 --frames <N> \
     --audio /tmp/<slug>/master_mix.wav --out-name <Master>.mp4 ...
   ```

## Gold-Standard Reference Implementations
- **`9:16` V13.0 Invincible God-Mode Flagship (`1080×1920`, `38.0s`):** `projects/log-kya-kahenge-godv2/`
- **`9:16` V10.5 Scientific/Creature Hybrid Short (`1080×1920`, `37.5s`):** `projects/extinct-yukon-wolf-pup-v8/`
- **`16:9` V6 IMAX 5-Minute Documentary (`1920×1080`, `5m 00s`):** `tools/monarch-cockroach/long_v6/`
