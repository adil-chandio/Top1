# Monarch V10.5 God-Level Hybrid 3D + Master NLE + Kinetic Typography SDK (`tools/monarch-v6-imax-sdk`)

Reusable, production-hardened 3D Cinema, Dual-FBO GPU Master NLE Seam Compositor, Depth-Occluded `Bebas Neue` 3D Sculptures, Box-Free Multi-Font Luxury Kinetic Typography (`Montserrat` + `Playfair Display`), `240 Hz` Sub-Frame `cannon-es` Bullet-Time, Optical HDR Shader, Volumetric & Newtonian Physics VFX, Eargasm Audio + Syllable-Valley Forced Word Aligner DSP, Parallel Raw-RGBA WebSocket Renderer, and Decoded-MP4 Forensic QA SDK for **every new 3D Short (`1080×1920`) and Long Documentary (`1920×1080`)** built in `Top1`.

## Quick Start for Any New Video Project

1. **Bootstrap the `/tmp` GPU + DSP + Luxury Fonts + `cannon-es` Runtime (1 command):**
   ```bash
   bash tools/monarch-v6-imax-sdk/bootstrap_v6_runtime.sh
   ```
2. **Import the SDK directly in your custom film's ES modules (DO NOT rewrite shaders, Dual-FBO NLE compositors, kinetic typography engines, font loaders, or renderers from scratch!):**
   ```js
   import {
     makeImaxMaterial,
     setImaxLightingPreset,
     createTexelSnappedShadowRig,
     buildNormalFromCanvas,
     createImaxOpticalPass,
     createVolumetricLightBlade,
     createVolumetricSpotlightCone,
     createLoopLockedDustMotes,
     createLaserTomographyScanner,
     createImpactShockwaveRing,
     createBallisticParticleSystem,
     GLM,
     buildLoftGeometry,
     createGroundContactAO,
     BUILTIN_HUMAN_GLBS,
     loadRiggedHumanActor,
     createCinemaCameraRig,
     assertSafeLatinGlyphs,
     loadVerifiedCinemaFonts,
     createGpuHudCompositor,
     // V10.5 Hybrid 3D + Master NLE + Box-Free Kinetic Typography SDK:
     createGodLevelNleCompositorV10,
     loadLuxuryKineticFonts,
     warpBulletTimeFrame,
     sampleSubframeRigidBody,
     buildKineticBeatsFromSpecs,
     getKineticScrimStrength,
     drawSculpturalPosterCoverV10,
     drawKineticTypographyV10,
   } from '/tools/monarch-v6-imax-sdk/index.js';
   ```
3. **Build Audio with Zero VO Stretch + Syllable-Locked Word Timestamps + GPU Audio Envelopes + EBU R128 Mastering:**
   Import from `tools/monarch-v6-imax-sdk/python/audio_eargasm_v7.py` and `tools/monarch-v6-imax-sdk/python/word_aligner_v10.py`.
4. **Run Mandatory 2-Pass Visual Pre-Flight (`preflight`) BEFORE Full Render (`render`):**
   ```bash
   node tools/monarch-v6-imax-sdk/cli/render_imax_ws.mjs --page /projects/<your-film>/page.html --mode preflight ...
   ```
   Visually inspect BOTH the Cover PNG and 16-Beat QA Sheet via `read_file`, fix every framing/clipping/prop/lighting/caption defect in Pass 2, then run `--mode render` and `verify_imax_mp4(...)` from `tools/monarch-v6-imax-sdk/python/forensic_qa_sdk.py`.

## Gold-Standard Reference Implementations in Repo
- **`9:16` V10.5 Hybrid 3D + Master NLE + Box-Free Kinetic Short (`1080×1920`, `37.5s`):** `projects/extinct-yukon-wolf-pup-v8/`
- **`9:16` V7 Ultra Monarch Short (`1080×1920`):** `projects/extinct-karoo-ultra-v7/`
- **`16:9` V6 Hollywood IMAX 5-Minute Feature Documentary (`1920×1080`, `5m 00s`):** `tools/monarch-cockroach/long_v6/`
- **Shared Rigged 53-Bone Human `.glb` Assets:** `tools/monarch-cockroach/v4/assets/{homeowner,researcher,athlete}.glb`
